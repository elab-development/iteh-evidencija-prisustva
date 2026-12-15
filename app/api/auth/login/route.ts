import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { getDatabase } from "../../../../db/client";
import { roles, users } from "../../../../db/schema";
import {
  createSessionToken,
  sessionCookieName,
  sessionCookieOptions,
  sessionDurationSeconds,
} from "../../../../lib/auth";
import { verifyPassword } from "../../../../lib/password";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const dummyPasswordHash = `scrypt:${"0".repeat(32)}:${"0".repeat(128)}`;

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Zahtev mora sadržati ispravan JSON." }, { status: 400 });
  }

  if (!body || typeof body !== "object") {
    return Response.json({ error: "Unesite email adresu i lozinku." }, { status: 400 });
  }

  const input = body as Record<string, unknown>;
  const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  const password = typeof input.password === "string" ? input.password : "";
  if (email.length > 254 || !emailPattern.test(email) || password.length < 1 || password.length > 128) {
    return Response.json({ error: "Unesite ispravnu email adresu i lozinku." }, { status: 400 });
  }

  try {
    const [user] = await getDatabase()
      .select({
        id: users.id,
        fullName: users.fullName,
        email: users.email,
        passwordHash: users.passwordHash,
        roleCode: roles.code,
        roleName: roles.name,
      })
      .from(users)
      .innerJoin(roles, eq(users.roleId, roles.id))
      .where(eq(users.email, email))
      .limit(1);

    const validPassword = user
      ? await verifyPassword(password, user.passwordHash)
      : await verifyPassword(password, dummyPasswordHash);

    if (!user || !user.passwordHash || !validPassword) {
      return Response.json({ error: "Email adresa ili lozinka nisu ispravni." }, { status: 401 });
    }

    const token = createSessionToken(user.id);
    const now = new Date();
    const cookieStore = await cookies();
    cookieStore.set(sessionCookieName, token, {
      ...sessionCookieOptions(),
      maxAge: sessionDurationSeconds,
      expires: new Date(now.getTime() + sessionDurationSeconds * 1000),
    });

    return Response.json({
      message: "Uspešno ste se prijavili.",
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        role: { code: user.roleCode, name: user.roleName },
      },
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    console.error("Prijava korisnika nije uspela.");
    return Response.json({ error: "Prijavljivanje trenutno nije moguće. Pokušajte ponovo." }, { status: 500 });
  }
}
