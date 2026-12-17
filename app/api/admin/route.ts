import { asc } from "drizzle-orm";
import { getDatabase } from "../../../db/client";
import { activities, departments, scheduleEntries, users } from "../../../db/schema";
import { adminJson, withAdmin } from "../../../lib/admin-api";

export async function GET(request: Request) {
  return withAdmin(request, async () => {
    const db = getDatabase();
    const [employees, departmentList, activityList, scheduled] = await db.transaction(async (tx) =>
      Promise.all([
        tx.select({ id: users.id, fullName: users.fullName, email: users.email, departmentId: users.departmentId })
          .from(users).orderBy(asc(users.fullName), asc(users.id)),
        tx.select().from(departments).orderBy(asc(departments.name)),
        tx.select().from(activities).orderBy(asc(activities.name)),
        tx.$count(scheduleEntries),
      ]), { isolationLevel: "repeatable read", accessMode: "read only" });

    return adminJson({
      employees,
      departments: departmentList,
      activities: activityList,
      stats: {
        employees: employees.length,
        departments: departmentList.length,
        activities: activityList.length,
        scheduled,
      },
    });
  });
}
