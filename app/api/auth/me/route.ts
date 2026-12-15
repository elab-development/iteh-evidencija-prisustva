import { cookies } from "next/headers";
import { getAuthenticatedUser, sessionCookieName, sessionCookieOptions } from "../../../../lib/auth";

export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      const cookieStore = await cookies();
      if (cookieStore.has(sessionCookieName)) {
        cookieStore.set(sessionCookieName, "", {
          ...sessionCookieOptions(),
          maxAge: 0,
          expires: new Date(0),
        });
      }
      return Response.json({ error: "Niste prijavljeni ili je sesija istekla." }, { status: 401, headers });
    }

    return Response.json({ user }, { headers });
  } catch {
    console.error("Čitanje prijavljene sesije nije uspelo.");
    return Response.json({ error: "Trenutno nije moguće proveriti sesiju." }, { status: 500, headers });
  }
}
