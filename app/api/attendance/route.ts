import { and, asc, eq, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDatabase } from "../../../db/client";
import { attendance, departments, scheduleEntries, users } from "../../../db/schema";
import { getAuthenticatedUser } from "../../../lib/auth";
import { canAccessAttendanceEmployee, getAttendanceAccess } from "../../../lib/attendance-permissions";
import { hasSameOrigin } from "../../../lib/csrf";

export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function errorResponse(error: string, status: number) {
  return Response.json({ error }, { status, headers });
}

export async function GET(request: Request) {
  try {
    const currentUser = await getAuthenticatedUser();
    if (!currentUser) return errorResponse("Za pregled evidencije morate biti prijavljeni.", 401);
    const access = await getAttendanceAccess(currentUser);
    if (!access) return errorResponse("Vaša uloga nema pristup evidenciji prisustva.", 403);

    const entryId = new URL(request.url).searchParams.get("scheduleEntryId");
    if (!entryId || !uuid.test(entryId)) {
      return errorResponse("Potreban je ispravan ID termina.", 400);
    }

    const database = getDatabase();
    const [selectedEntry] = await database.select({ id: users.id, departmentId: users.departmentId })
      .from(scheduleEntries)
      .innerJoin(users, eq(scheduleEntries.userId, users.id))
      .where(eq(scheduleEntries.id, entryId))
      .limit(1);
    if (!selectedEntry) return errorResponse("Termin nije pronađen.", 404);
    if (!canAccessAttendanceEmployee(access, selectedEntry)) {
      return errorResponse("Nemate dozvolu za pregled evidencije ovog zaposlenog.", 403);
    }

    const selected = alias(scheduleEntries, "selected");
    const conditions = [
      eq(selected.id, entryId),
    ];
    if (access.roleCode === "employee") conditions.push(eq(users.id, access.userId));
    if (access.roleCode === "manager") conditions.push(eq(users.departmentId, access.departmentId!));
    const rows = await database.select({
        scheduleEntryId: scheduleEntries.id,
        fullName: users.fullName,
        department: departments.name,
        status: attendance.status,
      })
      .from(selected)
      .innerJoin(scheduleEntries, and(
        eq(scheduleEntries.activityId, selected.activityId),
        eq(scheduleEntries.startsAt, selected.startsAt),
        eq(scheduleEntries.endsAt, selected.endsAt),
      ))
      .innerJoin(users, eq(users.id, scheduleEntries.userId))
      .innerJoin(departments, eq(departments.id, users.departmentId))
      .leftJoin(attendance, eq(attendance.scheduleEntryId, scheduleEntries.id))
      .where(and(...conditions))
      .orderBy(asc(users.fullName), asc(scheduleEntries.id));

    if (rows.length === 0) {
      return errorResponse("Termin nije pronađen.", 404);
    }

    return Response.json(rows, { headers });
  } catch {
    console.error("Čitanje evidencije prisustva nije uspelo.");
    return errorResponse("Nije moguće učitati evidenciju prisustva.", 500);
  }
}

export async function PUT(request: Request) {
  try {
    const currentUser = await getAuthenticatedUser();
    if (!currentUser) return errorResponse("Za evidentiranje prisustva morate biti prijavljeni.", 401);
    const access = await getAttendanceAccess(currentUser);
    if (!access) return errorResponse("Vaša uloga nema pravo izmene evidencije.", 403);
    if (!hasSameOrigin(request)) return errorResponse("Zahtev mora poticati sa ove aplikacije.", 403);

    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || !("scheduleEntryId" in body) || !("status" in body)) {
      return errorResponse("Pošaljite JSON sa ID-jem termina zaposlenog i statusom.", 400);
    }

    const { scheduleEntryId, status } = body;
    if (typeof scheduleEntryId !== "string" || !uuid.test(scheduleEntryId) ||
        (status !== "present" && status !== "absent" && status !== "excused")) {
      return errorResponse("Potreban je ispravan ID i status present, absent ili excused.", 400);
    }

    const saved = await getDatabase().transaction(async (tx) => {
      const [entry] = await tx.select({ id: users.id, departmentId: users.departmentId })
        .from(scheduleEntries)
        .innerJoin(users, eq(scheduleEntries.userId, users.id))
        .where(eq(scheduleEntries.id, scheduleEntryId))
        .for("key share");
      if (!entry) return undefined;
      if (!canAccessAttendanceEmployee(access, entry)) return false;

      const [record] = await tx.insert(attendance)
        .values({ scheduleEntryId, status })
        .onConflictDoUpdate({
          target: attendance.scheduleEntryId,
          set: { status, recordedAt: sql`now()` },
        })
        .returning({ scheduleEntryId: attendance.scheduleEntryId, status: attendance.status });
      return record;
    });

    if (!saved) {
      if (saved === false) return errorResponse("Nemate dozvolu za izmenu evidencije ovog zaposlenog.", 403);
      return errorResponse("Termin zaposlenog nije pronađen.", 404);
    }

    return Response.json(saved, { headers });
  } catch {
    console.error("Upis evidencije prisustva nije uspeo.");
    return errorResponse("Nije moguće sačuvati evidenciju prisustva.", 500);
  }
}

export async function DELETE(request: Request) {
  try {
    const currentUser = await getAuthenticatedUser();
    if (!currentUser) return errorResponse("Za izmenu evidencije morate biti prijavljeni.", 401);
    const access = await getAttendanceAccess(currentUser);
    if (!access) return errorResponse("Vaša uloga nema pravo izmene evidencije.", 403);
    if (!hasSameOrigin(request)) return errorResponse("Zahtev mora poticati sa ove aplikacije.", 403);

    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || !("scheduleEntryId" in body) ||
        typeof body.scheduleEntryId !== "string" || !uuid.test(body.scheduleEntryId)) {
      return errorResponse("Pošaljite JSON sa ispravnim ID-jem termina zaposlenog.", 400);
    }
    const scheduleEntryId = body.scheduleEntryId;

    const result = await getDatabase().transaction(async (tx) => {
      const [entry] = await tx.select({ id: users.id, departmentId: users.departmentId })
        .from(scheduleEntries)
        .innerJoin(users, eq(scheduleEntries.userId, users.id))
        .where(eq(scheduleEntries.id, scheduleEntryId))
        .for("key share");
      if (!entry) return "missing" as const;
      if (!canAccessAttendanceEmployee(access, entry)) return "forbidden" as const;
      const [deleted] = await tx.delete(attendance)
        .where(eq(attendance.scheduleEntryId, scheduleEntryId))
        .returning({ scheduleEntryId: attendance.scheduleEntryId });
      return deleted ? "deleted" as const : "unrecorded" as const;
    });

    if (result === "missing") return errorResponse("Termin zaposlenog nije pronađen.", 404);
    if (result === "forbidden") return errorResponse("Nemate dozvolu za izmenu evidencije ovog zaposlenog.", 403);
    return Response.json({ scheduleEntryId, status: null }, { headers });
  } catch {
    console.error("Brisanje oznake prisustva nije uspelo.");
    return errorResponse("Nije moguće ukloniti oznaku prisustva.", 500);
  }
}
