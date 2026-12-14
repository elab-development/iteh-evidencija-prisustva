import { randomBytes, scrypt as scryptCallback } from "node:crypto";
import { promisify } from "node:util";
import { eq } from "drizzle-orm";
import { getDatabase } from "../../../../db/client";
import { departments, roles, users } from "../../../../db/schema";

const scrypt = promisify(scryptCallback);
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const derivedKey = await scrypt(password, salt, 64) as Buffer;
  return `scrypt:${salt}:${derivedKey.toString("hex")}`;
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Zahtev mora sadržati ispravan JSON." }, { status: 400 });
  }

  if (!body || typeof body !== "object") {
    return Response.json({ error: "Unesite ime, email adresu i lozinku." }, { status: 400 });
  }

  const input = body as Record<string, unknown>;
  const fullName = typeof input.fullName === "string" ? input.fullName.trim() : "";
  const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  const password = typeof input.password === "string" ? input.password : "";

  if (fullName.length < 2 || fullName.length > 100) {
    return Response.json({ error: "Ime i prezime mora imati između 2 i 100 znakova." }, { status: 400 });
  }
  if (email.length > 254 || !emailPattern.test(email)) {
    return Response.json({ error: "Unesite ispravnu email adresu." }, { status: 400 });
  }
  if (password.length < 8 || password.length > 128) {
    return Response.json({ error: "Lozinka mora imati između 8 i 128 znakova." }, { status: 400 });
  }

  try {
    const db = getDatabase();
    const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    if (existing) {
      return Response.json({ error: "Nalog sa ovom email adresom već postoji." }, { status: 409 });
    }

    const [user] = await db.transaction(async (tx) => {
      const [employeeRole] = await tx.select({ id: roles.id }).from(roles)
        .where(eq(roles.code, "employee")).limit(1);
      const [unassignedDepartment] = await tx.select({ id: departments.id }).from(departments)
        .where(eq(departments.name, "Nedodeljeno")).limit(1);
      if (!employeeRole || !unassignedDepartment) {
        throw new Error("Nedostaju početne vrednosti u bazi.");
      }

      return tx.insert(users).values({
        fullName,
        email,
        passwordHash: await hashPassword(password),
        roleId: employeeRole.id,
        departmentId: unassignedDepartment.id,
      }).returning({ id: users.id });
    });

    return Response.json(
      { message: "Registracija je uspešna. Sada možete da se prijavite.", userId: user.id },
      { status: 201 },
    );
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "23505") {
      return Response.json({ error: "Nalog sa ovom email adresom već postoji." }, { status: 409 });
    }
    console.error("Registracija korisnika nije uspela.");
    return Response.json({ error: "Registracija trenutno nije moguća. Pokušajte ponovo." }, { status: 500 });
  }
}
