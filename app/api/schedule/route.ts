import { and, asc, eq, gte, lt } from "drizzle-orm";
import { getDatabase } from "../../../db/client";
import {
  activities,
  attendance,
  departments,
  scheduleEntries,
  users,
} from "../../../db/schema";

export const dynamic = "force-dynamic";

function parseDate(value: string | null) {
  if (value === null) {
    return undefined;
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  return date.toISOString().slice(0, 10) === value ? date : null;
}

export async function GET(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  const searchParams = new URL(request.url).searchParams;
  const from = parseDate(searchParams.get("from"));
  const to = parseDate(searchParams.get("to"));

  if (from === null || to === null || (from && to && from > to)) {
    return Response.json(
      { error: "Parametri from i to moraju biti ispravni datumi u formatu YYYY-MM-DD, a from ne sme biti posle to." },
      { status: 400, headers },
    );
  }

  const conditions = [];
  if (from) {
    conditions.push(gte(scheduleEntries.endsAt, from));
  }
  if (to) {
    const endExclusive = new Date(to);
    endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);
    conditions.push(lt(scheduleEntries.startsAt, endExclusive));
  }

  try {
    const query = getDatabase()
      .select({
        id: scheduleEntries.id,
        startsAt: scheduleEntries.startsAt,
        endsAt: scheduleEntries.endsAt,
        employee: users.fullName,
        department: departments.name,
        activity: activities.name,
        attendanceStatus: attendance.status,
      })
      .from(scheduleEntries)
      .innerJoin(users, eq(scheduleEntries.userId, users.id))
      .innerJoin(departments, eq(users.departmentId, departments.id))
      .innerJoin(activities, eq(scheduleEntries.activityId, activities.id))
      .leftJoin(attendance, eq(attendance.scheduleEntryId, scheduleEntries.id))
      .orderBy(asc(scheduleEntries.startsAt), asc(scheduleEntries.id));

    const entries = conditions.length
      ? await query.where(and(...conditions))
      : await query;

    return Response.json(entries, { headers });
  } catch {
    console.error("Upit za raspored aktivnosti nije uspeo.");
    return Response.json(
      { error: "Nije moguće učitati raspored aktivnosti." },
      { status: 500, headers },
    );
  }
}
