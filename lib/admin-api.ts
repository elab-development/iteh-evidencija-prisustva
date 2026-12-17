import { getAuthenticatedUser } from "./auth";
import { hasSameOrigin } from "./csrf";

export const adminRole = "administrator";
export const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function adminJson(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export function adminError(error: string, status: number) {
  return adminJson({ error }, status);
}

export async function withAdmin(request: Request, handle: () => Promise<Response>) {
  try {
    const currentUser = await getAuthenticatedUser();
    if (!currentUser) return adminError("Prijavite se da biste pristupili panelu.", 401);
    if (currentUser.role.code !== adminRole) {
      return adminError("Samo administrator ima pristup panelu.", 403);
    }
    if (request.method !== "GET" && !hasSameOrigin(request)) {
      return adminError("Zahtev za izmenu mora biti poslat sa ove aplikacije.", 403);
    }

    return await handle();
  } catch {
    console.error("Zahtev administratorskog panela nije uspeo.");
    return adminError("Zahtev trenutno nije moguće obraditi. Pokušajte ponovo.", 500);
  }
}
