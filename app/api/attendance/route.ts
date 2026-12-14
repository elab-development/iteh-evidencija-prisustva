import { and, asc, eq, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDatabase } from "../../../db/client";
import { attendance, departments, scheduleEntries, users } from "../../../db/schema";

export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function errorResponse(error: string, status: number) {
  return Response.json({ error }, { status, headers });
}

export async function GET(request: Request) {
  const entryId = new URL(request.url).searchParams.get("scheduleEntryId");
  if (!entryId || !uuid.test(entryId)) {
    return errorResponse("Potreban je ispravan ID termina.", 400);
  }

  try {
    const selected = alias(scheduleEntries, "selected");
    const rows = await getDatabase()
      .select({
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
      .where(eq(selected.id, entryId))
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

// TODO: Zahtevati prijavu i dozvolu za izmenu prisustva pre javne upotrebe.
export async function PUT(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || !("scheduleEntryId" in body) || !("status" in body)) {
    return errorResponse("Pošaljite JSON sa ID-jem termina zaposlenog i statusom.", 400);
  }

  const { scheduleEntryId, status } = body;
  if (typeof scheduleEntryId !== "string" || !uuid.test(scheduleEntryId) ||
      (status !== "present" && status !== "absent")) {
    return errorResponse("Potreban je ispravan ID i status present ili absent.", 400);
  }

  try {
    const saved = await getDatabase().transaction(async (tx) => {
      const [entry] = await tx.select({ id: scheduleEntries.id })
        .from(scheduleEntries)
        .where(eq(scheduleEntries.id, scheduleEntryId))
        .for("key share");
      if (!entry) return undefined;

      const [record] = await tx.insert(attendance)
        .values({ scheduleEntryId: entry.id, status })
        .onConflictDoUpdate({
          target: attendance.scheduleEntryId,
          set: { status, recordedAt: sql`now()` },
        })
        .returning({ scheduleEntryId: attendance.scheduleEntryId, status: attendance.status });
      return record;
    });

    if (!saved) {
      return errorResponse("Termin zaposlenog nije pronađen.", 404);
    }

    return Response.json(saved, { headers });
  } catch {
    console.error("Upis evidencije prisustva nije uspeo.");
    return errorResponse("Nije moguće sačuvati evidenciju prisustva.", 500);
  }
}
