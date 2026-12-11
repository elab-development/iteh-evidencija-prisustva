import "dotenv/config";
import { eq, inArray } from "drizzle-orm";
import { closeDatabase, getDatabase } from "../db/client";
import { activities, departments, roles, users } from "../db/schema";

const employees = [
  { fullName: "Ana Petrović", email: "ana.petrovic@example.invalid", department: "Razvoj" },
  { fullName: "Marko Jovanović", email: "marko.jovanovic@example.invalid", department: "Podrška" },
  { fullName: "Jelena Ilić", email: "jelena.ilic@example.invalid", department: "Administracija" },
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
  });
}

seed()
  .then(() => console.log("Početni testni podaci su spremni."))
  .catch(() => {
    console.error("Unos testnih podataka nije uspeo. Proverite .env, bazu i migracije.");
    process.exitCode = 1;
  })
  .finally(closeDatabase);
