import { asc, eq } from "drizzle-orm";
import { getDatabase } from "../../../db/client";
import { departments, users } from "../../../db/schema";
import { getAuthenticatedUser } from "../../../lib/auth";
import { getAttendanceAccess } from "../../../lib/attendance-permissions";

export const dynamic = "force-dynamic";

export async function GET() {
  const headers = { "Cache-Control": "no-store" };

  try {
    const currentUser = await getAuthenticatedUser();
    if (!currentUser) {
      return Response.json({ error: "Za pregled zaposlenih morate biti prijavljeni." }, { status: 401, headers });
    }

    const access = await getAttendanceAccess(currentUser);
    if (!access) {
      return Response.json({ error: "Vaša uloga nema pristup podacima zaposlenih." }, { status: 403, headers });
    }

    const query = getDatabase()
      .select({ id: users.id, fullName: users.fullName, department: departments.name })
      .from(users)
      .innerJoin(departments, eq(users.departmentId, departments.id))
      .orderBy(asc(users.fullName), asc(users.id));
    const employees = access.roleCode === "administrator"
      ? await query
      : access.roleCode === "manager"
        ? await query.where(eq(users.departmentId, access.departmentId!))
        : await query.where(eq(users.id, access.userId));

    return Response.json(employees, { headers });
  } catch {
    console.error("Upit za listu zaposlenih nije uspeo.");
    return Response.json(
      { error: "Nije moguće učitati zaposlene." },
      { status: 500, headers },
    );
  }
}
