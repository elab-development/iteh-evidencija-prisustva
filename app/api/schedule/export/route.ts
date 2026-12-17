import { and, asc, eq } from "drizzle-orm";
import { getDatabase } from "../../../../db/client";
import { activities, departments, scheduleEntries, users } from "../../../../db/schema";
import { getAuthenticatedUser } from "../../../../lib/auth";
import { getAttendanceAccess } from "../../../../lib/attendance-permissions";
import { buildICalendar } from "../../../../lib/icalendar";

export const dynamic = "force-dynamic";

const headers = {
  "Cache-Control": "private, no-store",
  "Content-Disposition": "attachment; filename=\"evidencija-prisustva.ics\"",
  "Content-Type": "text/calendar; charset=utf-8; method=PUBLISH",
  "X-Content-Type-Options": "nosniff",
};

function errorResponse(message: string, status: number) {
  return Response.json({ error: message }, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function GET() {
  try {
    const currentUser = await getAuthenticatedUser();
    if (!currentUser) {
      return errorResponse("Za izvoz kalendara morate biti prijavljeni.", 401);
    }

    const access = await getAttendanceAccess(currentUser);
    if (!access) {
      return errorResponse("Vaša uloga nema dozvolu za izvoz kalendara.", 403);
    }

    const conditions = [];
    if (access.roleCode === "employee") conditions.push(eq(users.id, access.userId));
    if (access.roleCode === "manager") conditions.push(eq(users.departmentId, access.departmentId!));

    const query = getDatabase()
      .select({
        id: scheduleEntries.id,
        activity: activities.name,
        activityDescription: activities.description,
        employee: users.fullName,
        department: departments.name,
        startsAt: scheduleEntries.startsAt,
        endsAt: scheduleEntries.endsAt,
      })
      .from(scheduleEntries)
      .innerJoin(users, eq(scheduleEntries.userId, users.id))
      .innerJoin(departments, eq(users.departmentId, departments.id))
      .innerJoin(activities, eq(scheduleEntries.activityId, activities.id))
      .orderBy(asc(scheduleEntries.startsAt), asc(scheduleEntries.id));

    const events = conditions.length ? await query.where(and(...conditions)) : await query;
    const calendar = buildICalendar(events);
    return new Response(calendar, { headers });
  } catch {
    console.error("Izvoz kalendara nije uspeo.");
    return errorResponse("Nije moguće izvesti kalendar. Pokušajte ponovo.", 500);
  }
}
