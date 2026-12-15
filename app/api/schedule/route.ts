import { and, asc, eq, gt, gte, lt, ne } from "drizzle-orm";
import { getDatabase } from "../../../db/client";
import { activities, attendance, departments, scheduleEntries, users } from "../../../db/schema";
import { getAuthenticatedUser } from "../../../lib/auth";
import { getAttendanceAccess, type AttendanceAccess } from "../../../lib/attendance-permissions";
import { belgradeDateTimeToUtc } from "../../../lib/schedule-time";
import { hasSameOrigin } from "../../../lib/csrf";

export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

type ScheduleFields = {
  userId: string;
  activityId: string;
  startsAt: Date;
  endsAt: Date;
};

function errorResponse(error: string, status: number) {
  return Response.json({ error }, { status, headers });
}

function parseDate(value: string | null) {
  if (value === null) return undefined;
  if (!datePattern.test(value)) return null;

  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : null;
}

function parseScheduleFields(input: Record<string, unknown>): ScheduleFields | null {
  if (typeof input.userId !== "string" || !uuidPattern.test(input.userId) ||
      typeof input.activityId !== "string" || !uuidPattern.test(input.activityId) ||
      typeof input.date !== "string" || typeof input.startTime !== "string" ||
      typeof input.endTime !== "string") {
    return null;
  }

  const startsAt = belgradeDateTimeToUtc(input.date, input.startTime);
  const endsAt = belgradeDateTimeToUtc(input.date, input.endTime);
  if (!startsAt || !endsAt || endsAt <= startsAt) return null;
  return { userId: input.userId, activityId: input.activityId, startsAt, endsAt };
}

function canManageSchedule(access: AttendanceAccess) {
  return access.roleCode === "administrator" || access.roleCode === "manager";
}

function canManageDepartment(access: AttendanceAccess, departmentId: string) {
  return access.roleCode === "administrator" ||
    (access.roleCode === "manager" && access.departmentId === departmentId);
}

async function requireEditor() {
  try {
    const currentUser = await getAuthenticatedUser();
    if (!currentUser) return { response: errorResponse("Za upravljanje rasporedom morate biti prijavljeni.", 401) };

    const access = await getAttendanceAccess(currentUser);
    if (!access) return { response: errorResponse("Vaša uloga nema pristup rasporedu.", 403) };
    if (!canManageSchedule(access)) {
      return { response: errorResponse("Zaposleni mogu da pregledaju, ali ne mogu da menjaju raspored.", 403) };
    }
    return { access };
  } catch {
    console.error("Provera dozvola za raspored nije uspela.");
    return { response: errorResponse("Nije moguće proveriti dozvole za raspored.", 500) };
  }
}

function isUniqueViolation(error: unknown) {
  return error !== null && typeof error === "object" && "code" in error && error.code === "23505";
}

export async function GET(request: Request) {
  try {
    const currentUser = await getAuthenticatedUser();
    if (!currentUser) return errorResponse("Za pregled kalendara morate biti prijavljeni.", 401);
    const access = await getAttendanceAccess(currentUser);
    if (!access) return errorResponse("Vaša uloga nema pristup kalendaru.", 403);

    const searchParams = new URL(request.url).searchParams;
    const from = parseDate(searchParams.get("from"));
    const to = parseDate(searchParams.get("to"));
    if (from === null || to === null || (from && to && from > to)) {
      return errorResponse("Parametri from i to moraju biti ispravni datumi u formatu YYYY-MM-DD, a from ne sme biti posle to.", 400);
    }

    const conditions = [];
    if (access.roleCode === "employee") conditions.push(eq(users.id, access.userId));
    if (access.roleCode === "manager") conditions.push(eq(users.departmentId, access.departmentId!));
    if (from) conditions.push(gte(scheduleEntries.endsAt, from));
    if (to) {
      const endExclusive = new Date(to);
      endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);
      conditions.push(lt(scheduleEntries.startsAt, endExclusive));
    }

    const query = getDatabase()
      .select({
        id: scheduleEntries.id,
        employeeId: users.id,
        activityId: activities.id,
        startsAt: scheduleEntries.startsAt,
        endsAt: scheduleEntries.endsAt,
        employee: users.fullName,
        department: departments.name,
        activity: activities.name,
      })
      .from(scheduleEntries)
      .innerJoin(users, eq(scheduleEntries.userId, users.id))
      .innerJoin(departments, eq(users.departmentId, departments.id))
      .innerJoin(activities, eq(scheduleEntries.activityId, activities.id))
      .orderBy(asc(scheduleEntries.startsAt), asc(scheduleEntries.id));

    const entries = conditions.length ? await query.where(and(...conditions)) : await query;
    return Response.json(entries, { headers });
  } catch {
    console.error("Upit za listu termina nije uspeo.");
    return errorResponse("Nije moguće učitati raspored aktivnosti.", 500);
  }
}

export async function POST(request: Request) {
  const editor = await requireEditor();
  if ("response" in editor) return editor.response;
  if (!hasSameOrigin(request)) return errorResponse("Zahtev mora poticati sa ove aplikacije.", 403);

  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return errorResponse("Pošaljite podatke za zaposlenog, aktivnost, datum i vreme.", 400);
  }
  const fields = parseScheduleFields(body as Record<string, unknown>);
  if (!fields) return errorResponse("Proverite zaposlenog, aktivnost, datum i interval vremena.", 400);

  try {
    const result = await getDatabase().transaction(async (tx) => {
      const [employee] = await tx.select({ id: users.id, departmentId: users.departmentId })
        .from(users)
        .where(eq(users.id, fields.userId))
        .for("update")
        .limit(1);
      if (!employee) return { kind: "employee-missing" as const };
      if (!canManageDepartment(editor.access, employee.departmentId)) return { kind: "forbidden" as const };

      const [activity] = await tx.select({ id: activities.id }).from(activities)
        .where(eq(activities.id, fields.activityId)).limit(1);
      if (!activity) return { kind: "activity-missing" as const };

      const [overlap] = await tx.select({ id: scheduleEntries.id })
        .from(scheduleEntries)
        .where(and(
          eq(scheduleEntries.userId, fields.userId),
          lt(scheduleEntries.startsAt, fields.endsAt),
          gt(scheduleEntries.endsAt, fields.startsAt),
        ))
        .limit(1);
      if (overlap) return { kind: "overlap" as const };

      const [created] = await tx.insert(scheduleEntries).values({
        userId: fields.userId,
        activityId: fields.activityId,
        startsAt: fields.startsAt,
        endsAt: fields.endsAt,
      }).returning({ id: scheduleEntries.id });
      return { kind: "created" as const, id: created.id };
    });

    if (result.kind === "employee-missing") return errorResponse("Izabrani zaposleni ne postoji.", 404);
    if (result.kind === "activity-missing") return errorResponse("Izabrana aktivnost ne postoji.", 404);
    if (result.kind === "forbidden") return errorResponse("Menadžer može da raspoređuje samo zaposlene iz svog odeljenja.", 403);
    if (result.kind === "overlap") return errorResponse("Zaposleni već ima termin koji se preklapa sa ovim vremenom.", 409);
    return Response.json({ id: result.id, message: "Termin je uspešno dodat." }, { status: 201, headers });
  } catch (error) {
    if (isUniqueViolation(error)) return errorResponse("Ovaj termin je već unet za zaposlenog.", 409);
    console.error("Dodavanje termina nije uspelo.");
    return errorResponse("Nije moguće dodati termin. Pokušajte ponovo.", 500);
  }
}

export async function PUT(request: Request) {
  const editor = await requireEditor();
  if ("response" in editor) return editor.response;
  if (!hasSameOrigin(request)) return errorResponse("Zahtev mora poticati sa ove aplikacije.", 403);

  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return errorResponse("Pošaljite ID termina i podatke za izmenu.", 400);
  }
  const input = body as Record<string, unknown>;
  if (typeof input.id !== "string" || !uuidPattern.test(input.id)) {
    return errorResponse("ID termina nije ispravan.", 400);
  }
  const fields = parseScheduleFields(input);
  if (!fields) return errorResponse("Proverite zaposlenog, aktivnost, datum i interval vremena.", 400);

  try {
    const result = await getDatabase().transaction(async (tx) => {
      const [existing] = await tx.select({
        id: scheduleEntries.id,
        userId: scheduleEntries.userId,
        activityId: scheduleEntries.activityId,
        startsAt: scheduleEntries.startsAt,
        endsAt: scheduleEntries.endsAt,
        departmentId: users.departmentId,
      })
        .from(scheduleEntries)
        .innerJoin(users, eq(scheduleEntries.userId, users.id))
        .where(eq(scheduleEntries.id, input.id as string))
        .for("update")
        .limit(1);
      if (!existing) return { kind: "missing" as const };
      if (!canManageDepartment(editor.access, existing.departmentId)) return { kind: "forbidden" as const };

      const [employee] = await tx.select({ id: users.id, departmentId: users.departmentId })
        .from(users).where(eq(users.id, fields.userId)).for("update").limit(1);
      if (!employee) return { kind: "employee-missing" as const };
      if (!canManageDepartment(editor.access, employee.departmentId)) return { kind: "forbidden" as const };

      const [activity] = await tx.select({ id: activities.id }).from(activities)
        .where(eq(activities.id, fields.activityId)).limit(1);
      if (!activity) return { kind: "activity-missing" as const };

      const changed = existing.userId !== fields.userId || existing.activityId !== fields.activityId ||
        existing.startsAt.getTime() !== fields.startsAt.getTime() ||
        existing.endsAt.getTime() !== fields.endsAt.getTime();
      const [attendanceRecord] = await tx.select({ id: attendance.id }).from(attendance)
        .where(eq(attendance.scheduleEntryId, existing.id)).limit(1);
      if (attendanceRecord && changed) return { kind: "has-attendance" as const };
      if (!changed) return { kind: "updated" as const };

      const [overlap] = await tx.select({ id: scheduleEntries.id })
        .from(scheduleEntries)
        .where(and(
          eq(scheduleEntries.userId, fields.userId),
          lt(scheduleEntries.startsAt, fields.endsAt),
          gt(scheduleEntries.endsAt, fields.startsAt),
          ne(scheduleEntries.id, existing.id),
        ))
        .limit(1);
      if (overlap) return { kind: "overlap" as const };

      await tx.update(scheduleEntries).set({
        userId: fields.userId,
        activityId: fields.activityId,
        startsAt: fields.startsAt,
        endsAt: fields.endsAt,
      }).where(eq(scheduleEntries.id, existing.id));
      return { kind: "updated" as const };
    });

    if (result.kind === "missing") return errorResponse("Termin nije pronađen.", 404);
    if (result.kind === "employee-missing") return errorResponse("Izabrani zaposleni ne postoji.", 404);
    if (result.kind === "activity-missing") return errorResponse("Izabrana aktivnost ne postoji.", 404);
    if (result.kind === "forbidden") return errorResponse("Nemate dozvolu da menjate termin za ovog zaposlenog.", 403);
    if (result.kind === "has-attendance") return errorResponse("Termin ima evidentirano prisustvo i ne može se menjati.", 409);
    if (result.kind === "overlap") return errorResponse("Zaposleni već ima termin koji se preklapa sa ovim vremenom.", 409);
    return Response.json({ id: input.id, message: "Termin je uspešno izmenjen." }, { headers });
  } catch (error) {
    if (isUniqueViolation(error)) return errorResponse("Ovaj termin je već unet za zaposlenog.", 409);
    console.error("Izmena termina nije uspela.");
    return errorResponse("Nije moguće izmeniti termin. Pokušajte ponovo.", 500);
  }
}

export async function DELETE(request: Request) {
  const editor = await requireEditor();
  if ("response" in editor) return editor.response;
  if (!hasSameOrigin(request)) return errorResponse("Zahtev mora poticati sa ove aplikacije.", 403);

  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body) ||
      !("id" in body) || typeof body.id !== "string" || !uuidPattern.test(body.id)) {
    return errorResponse("Pošaljite ispravan ID termina koji želite da obrišete.", 400);
  }
  const entryId = body.id;

  try {
    const result = await getDatabase().transaction(async (tx) => {
      const [existing] = await tx.select({
        id: scheduleEntries.id,
        departmentId: users.departmentId,
      })
        .from(scheduleEntries)
        .innerJoin(users, eq(scheduleEntries.userId, users.id))
        .where(eq(scheduleEntries.id, entryId))
        .for("update")
        .limit(1);
      if (!existing) return "missing" as const;
      if (!canManageDepartment(editor.access, existing.departmentId)) return "forbidden" as const;

      const [attendanceRecord] = await tx.select({ id: attendance.id }).from(attendance)
        .where(eq(attendance.scheduleEntryId, existing.id)).limit(1);
      if (attendanceRecord) return "has-attendance" as const;

      await tx.delete(scheduleEntries).where(eq(scheduleEntries.id, existing.id));
      return "deleted" as const;
    });

    if (result === "missing") return errorResponse("Termin nije pronađen.", 404);
    if (result === "forbidden") return errorResponse("Nemate dozvolu da obrišete termin za ovog zaposlenog.", 403);
    if (result === "has-attendance") return errorResponse("Termin ima evidentirano prisustvo i ne može se obrisati.", 409);
    return Response.json({ id: entryId, message: "Termin je uspešno obrisan." }, { headers });
  } catch {
    console.error("Brisanje termina nije uspelo.");
    return errorResponse("Nije moguće obrisati termin. Pokušajte ponovo.", 500);
  }
}
