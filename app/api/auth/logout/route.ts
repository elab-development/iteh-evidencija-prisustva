import { cookies } from "next/headers";
import { sessionCookieName, sessionCookieOptions } from "../../../../lib/auth";

export async function POST() {
  const cookieStore = await cookies();
  cookieStore.set(sessionCookieName, "", {
    ...sessionCookieOptions(),
    maxAge: 0,
    expires: new Date(0),
  });

  return Response.json({ message: "Uspešno ste se odjavili." }, {
    headers: { "Cache-Control": "no-store" },
  });
}
