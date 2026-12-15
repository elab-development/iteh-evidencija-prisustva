import { and, asc, desc, eq, gte, ilike, isNull, lt } from "drizzle-orm";
import { getDatabase } from "../../../../db/client";
import {
  activities,
  attendance,
  departments,
  scheduleEntries,
  users,
} from "../../../../db/schema";
import { getAuthenticatedUser } from "../../../../lib/auth";
import { getAttendanceAccess } from "../../../../lib/attendance-permissions";

export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const statuses = ["present", "absent", "excused", "unrecorded"] as const;
type StatusFilter = (typeof statuses)[number];

function errorResponse(error: string, status: number) {
  return Response.json({ error }, { status, headers });
}

function parseDate(value: string | null) {
  if (!value) return undefined;
  if (!datePattern.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return date.toISOString().slice(0, 10) === value ? value : null;
}

function addDate(date: string, days: number) {
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function belgradeMidnight(date: string) {
  const guess = new Date(`${date}T00:00:00.000Z`);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Belgrade",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(guess);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, Number(value)]));
  const localAsUtc = Date.UTC(values.year, values.month - 1, values.day, values.hour, values.minute, values.second);
  const offset = localAsUtc - guess.getTime();
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day) - offset);
}

function scopeFor(access: NonNullable<Awaited<ReturnType<typeof getAttendanceAccess>>>) {
  if (access.roleCode === "administrator") return undefined;
  if (access.roleCode === "manager") return eq(users.departmentId, access.departmentId!);
  return eq(users.id, access.userId);
}

export async function GET(request: Request) {
  try {
    const user = await getAuthenticatedUser();
    if (!user) return errorResponse("Za pregled evidencije morate biti prijavljeni.", 401);
    const access = await getAttendanceAccess(user);
    if (!access) return errorResponse("Vaša uloga nema pristup evidenciji prisustva.", 403);

    const params = new URL(request.url).searchParams;
    const employee = params.get("employee")?.trim() ?? "";
    const departmentId = params.get("departmentId") || undefined;
    const activityId = params.get("activityId") || undefined;
    const from = parseDate(params.get("from"));
    const to = parseDate(params.get("to"));
    const statusParam = params.get("status") || undefined;

    if (employee.length > 100) return errorResponse("Pretraga imena ne sme biti duža od 100 znakova.", 400);
    if ((departmentId && !uuid.test(departmentId)) || (activityId && !uuid.test(activityId))) {
      return errorResponse("Filter odeljenja ili aktivnosti nije ispravan.", 400);
    }
    if (from === null || to === null || (from && to && from > to)) {
      return errorResponse("Datumi moraju biti u formatu YYYY-MM-DD, a početni datum ne sme biti posle krajnjeg.", 400);
    }
    if (statusParam && !statuses.includes(statusParam as StatusFilter)) {
      return errorResponse("Status mora biti present, absent, excused ili unrecorded.", 400);
    }
    const statusValue = statusParam as StatusFilter | undefined;

    const conditions = [];
    const scope = scopeFor(access);
    if (scope) conditions.push(scope);
    if (employee) conditions.push(ilike(users.fullName, `%${employee.replace(/[\\%_]/g, "\\$&")}%`));
    if (departmentId) conditions.push(eq(users.departmentId, departmentId));
    if (activityId) conditions.push(eq(scheduleEntries.activityId, activityId));
    if (from) conditions.push(gte(scheduleEntries.startsAt, belgradeMidnight(from)));
    if (to) conditions.push(lt(scheduleEntries.startsAt, belgradeMidnight(addDate(to, 1))));
    if (statusValue === "unrecorded") conditions.push(isNull(attendance.id));
    else if (statusValue) conditions.push(eq(attendance.status, statusValue));

    const database = getDatabase();
    const recordsQuery = database.select({
      scheduleEntryId: scheduleEntries.id,
      employeeId: users.id,
      fullName: users.fullName,
      departmentId: departments.id,
      department: departments.name,
      activityId: activities.id,
      activity: activities.name,
      startsAt: scheduleEntries.startsAt,
      endsAt: scheduleEntries.endsAt,
      status: attendance.status,
    })
      .from(scheduleEntries)
      .innerJoin(users, eq(scheduleEntries.userId, users.id))
      .innerJoin(departments, eq(users.departmentId, departments.id))
      .innerJoin(activities, eq(scheduleEntries.activityId, activities.id))
      .leftJoin(attendance, eq(attendance.scheduleEntryId, scheduleEntries.id))
      .orderBy(desc(scheduleEntries.startsAt), asc(users.fullName), asc(scheduleEntries.id));

    const departmentQuery = database.selectDistinct({ id: departments.id, name: departments.name })
      .from(scheduleEntries)
      .innerJoin(users, eq(scheduleEntries.userId, users.id))
      .innerJoin(departments, eq(users.departmentId, departments.id))
      .orderBy(asc(departments.name));
    const activityQuery = database.selectDistinct({ id: activities.id, name: activities.name })
      .from(scheduleEntries)
      .innerJoin(users, eq(scheduleEntries.userId, users.id))
      .innerJoin(activities, eq(scheduleEntries.activityId, activities.id))
      .orderBy(asc(activities.name));

    const [records, availableDepartments, availableActivities] = await Promise.all([
      conditions.length ? recordsQuery.where(and(...conditions)) : recordsQuery,
      scope ? departmentQuery.where(scope) : departmentQuery,
      scope ? activityQuery.where(scope) : activityQuery,
    ]);

    return Response.json({
      records,
      filters: { departments: availableDepartments, activities: availableActivities },
    }, { headers });
  } catch {
    console.error("Čitanje evidencije prisustva nije uspelo.");
    return errorResponse("Nije moguće učitati evidenciju prisustva.", 500);
  }
}
