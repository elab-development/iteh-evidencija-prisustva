import "dotenv/config";
import { eq, inArray } from "drizzle-orm";
import { closeDatabase, getDatabase } from "../db/client";
import {
  activities,
  departments,
  roles,
  scheduleEntries,
  users,
} from "../db/schema";

const employees = [
  { fullName: "Ana Petrović", email: "ana.petrovic@example.invalid", department: "Razvoj" },
  { fullName: "Marko Jovanović", email: "marko.jovanovic@example.invalid", department: "Podrška" },
  { fullName: "Jelena Ilić", email: "jelena.ilic@example.invalid", department: "Administracija" },
];

const testSchedule = [
  {
    email: "ana.petrovic@example.invalid",
    activity: "Obuka",
    startsAt: new Date("2026-12-14T09:00:00.000Z"),
    endsAt: new Date("2026-12-14T10:00:00.000Z"),
  },
  {
    email: "ana.petrovic@example.invalid",
    activity: "Sastanak",
    startsAt: new Date("2026-12-15T11:00:00.000Z"),
    endsAt: new Date("2026-12-15T12:00:00.000Z"),
  },
  {
    email: "marko.jovanovic@example.invalid",
    activity: "Redovan rad",
    startsAt: new Date("2026-12-14T08:00:00.000Z"),
    endsAt: new Date("2026-12-14T16:00:00.000Z"),
  },
  {
    email: "jelena.ilic@example.invalid",
    activity: "Sastanak",
    startsAt: new Date("2026-12-16T13:00:00.000Z"),
    endsAt: new Date("2026-12-16T14:00:00.000Z"),
  },
];

async function seed() {
  const departmentNames = [...new Set(employees.map((employee) => employee.department))];

  await getDatabase().transaction(async (tx) => {
    await tx.insert(roles).values({ code: "employee", name: "Zaposleni" })
      .onConflictDoNothing({ target: roles.code });
    const [role] = await tx.select({ id: roles.id }).from(roles)
      .where(eq(roles.code, "employee"));

    await tx.insert(departments).values(departmentNames.map((name) => ({ name })))
      .onConflictDoNothing({ target: departments.name });
    const departmentRows = await tx.select().from(departments)
      .where(inArray(departments.name, departmentNames));
    const departmentIds = new Map(departmentRows.map(({ name, id }) => [name, id]));

    await tx.insert(activities).values([
      { name: "Redovan rad" },
      { name: "Obuka" },
      { name: "Sastanak" },
    ]).onConflictDoNothing({ target: activities.name });

    await tx.insert(users).values(employees.map(({ department, ...employee }) => {
      const departmentId = departmentIds.get(department);
      if (!departmentId) {
        throw new Error(`Nedostaje odeljenje: ${department}`);
      }

      return { ...employee, departmentId, roleId: role.id };
    })).onConflictDoNothing({ target: users.email });

    const employeeRows = await tx.select({ id: users.id, email: users.email }).from(users)
      .where(inArray(users.email, employees.map(({ email }) => email)));
    const employeeIds = new Map(employeeRows.map(({ email, id }) => [email, id]));
    const activityRows = await tx.select({ id: activities.id, name: activities.name }).from(activities)
      .where(inArray(activities.name, ["Redovan rad", "Obuka", "Sastanak"]));
    const activityIds = new Map(activityRows.map(({ name, id }) => [name, id]));
    const existingEntries = await tx.select({
      userId: scheduleEntries.userId,
      activityId: scheduleEntries.activityId,
      startsAt: scheduleEntries.startsAt,
      endsAt: scheduleEntries.endsAt,
    }).from(scheduleEntries);
    const existingKeys = new Set(existingEntries.map(({ userId, activityId, startsAt, endsAt }) =>
      `${userId}:${activityId}:${startsAt.toISOString()}:${endsAt.toISOString()}`
    ));
    const entriesToInsert = testSchedule.flatMap(({ email, activity, startsAt, endsAt }) => {
      const userId = employeeIds.get(email);
      const activityId = activityIds.get(activity);
      if (!userId || !activityId) {
        throw new Error(`Nedostaje zaposleni ili aktivnost za termin: ${email}, ${activity}`);
      }

      const key = `${userId}:${activityId}:${startsAt.toISOString()}:${endsAt.toISOString()}`;
      if (existingKeys.has(key)) {
        return [];
      }

      existingKeys.add(key);
      return [{ userId, activityId, startsAt, endsAt }];
    });

    if (entriesToInsert.length > 0) {
      await tx.insert(scheduleEntries).values(entriesToInsert);
    }
  });
}

seed()
  .then(() => console.log("Početni testni podaci su spremni."))
  .catch(() => {
    console.error("Unos testnih podataka nije uspeo. Proverite .env, bazu i migracije.");
    process.exitCode = 1;
  })
  .finally(closeDatabase);
