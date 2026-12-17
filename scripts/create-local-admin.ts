import "dotenv/config";
import { randomBytes, randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { closeDatabase, getDatabase } from "../db/client";
import { departments, roles, users } from "../db/schema";
import { hashPassword } from "../lib/password";

async function createLocalAdmin() {
  if (process.env.NODE_ENV === "production" || !process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error("Pokrenite skriptu direktno u lokalnom razvojnom terminalu.");
  }

  const email = `admin-${randomUUID()}@example.invalid`;
  const password = randomBytes(24).toString("base64url");
  const passwordHash = await hashPassword(password);

  await getDatabase().transaction(async (tx) => {
    await tx.insert(roles).values({ code: "administrator", name: "Administrator" })
      .onConflictDoNothing({ target: roles.code });
    await tx.insert(departments).values({ name: "Nedodeljeno" })
      .onConflictDoNothing({ target: departments.name });
    const [role] = await tx.select({ id: roles.id }).from(roles)
      .where(eq(roles.code, "administrator"));
    const [department] = await tx.select({ id: departments.id }).from(departments)
      .where(eq(departments.name, "Nedodeljeno"));

    await tx.insert(users).values({
      fullName: "Lokalni test administrator",
      email,
      passwordHash,
      roleId: role.id,
      departmentId: department.id,
    });
  });

  console.log(`Lokalni testni nalog je kreiran.\nEmail: ${email}\nLozinka: ${password}`);
}

createLocalAdmin()
  .catch(() => {
    console.error("Testni nalog nije kreiran. Koristite lokalni interaktivni terminal i proverite bazu i migracije.");
    process.exitCode = 1;
  })
  .finally(closeDatabase);
