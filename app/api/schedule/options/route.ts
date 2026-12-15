import { asc, eq } from "drizzle-orm";
import { getDatabase } from "../../../../db/client";
import { activities, departments, users } from "../../../../db/schema";
import { getAuthenticatedUser } from "../../../../lib/auth";
import { getAttendanceAccess } from "../../../../lib/attendance-permissions";

export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };

export async function GET() {
  try {
    const currentUser = await getAuthenticatedUser();
    if (!currentUser) {
      return Response.json({ error: "Za pregled kalendara morate biti prijavljeni." }, { status: 401, headers });
    }

    const access = await getAttendanceAccess(currentUser);
    if (!access) {
      return Response.json({ error: "Vaša uloga nema pristup kalendaru." }, { status: 403, headers });
    }

    const canManage = access.roleCode === "administrator" || access.roleCode === "manager";
    if (!canManage) {
      return Response.json({ canManage: false, employees: [], activities: [] }, { headers });
    }

    const database = getDatabase();
    const employeeQuery = database.select({
      id: users.id,
      fullName: users.fullName,
      department: departments.name,
    }).from(users)
      .innerJoin(departments, eq(users.departmentId, departments.id))
      .orderBy(asc(users.fullName), asc(users.id));
    const activityQuery = database.select({ id: activities.id, name: activities.name })
      .from(activities)
      .orderBy(asc(activities.name), asc(activities.id));

    const [employees, activityOptions] = access.roleCode === "manager"
      ? await Promise.all([
          employeeQuery.where(eq(users.departmentId, access.departmentId!)),
          activityQuery,
        ])
      : await Promise.all([employeeQuery, activityQuery]);

    return Response.json({ canManage, employees, activities: activityOptions }, { headers });
  } catch {
    console.error("Učitavanje izbora za kalendar nije uspelo.");
    return Response.json({ error: "Nije moguće učitati podatke za kalendar." }, { status: 500, headers });
  }
}
