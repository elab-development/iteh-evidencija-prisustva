import { cookies } from "next/headers";
import { sessionCookieName, sessionCookieOptions } from "../../../../lib/auth";
import { hasSameOrigin } from "../../../../lib/csrf";

export async function POST(request: Request) {
  if (!hasSameOrigin(request)) {
    return Response.json({ error: "Zahtev mora poticati sa ove aplikacije." }, { status: 403 });
  }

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
