import { asc, eq } from "drizzle-orm";
import { getDatabase } from "../../../db/client";
import { departments, users } from "../../../db/schema";

export const dynamic = "force-dynamic";

export async function GET() {
  const headers = { "Cache-Control": "no-store" };

  try {
    const employees = await getDatabase()
      .select({ id: users.id, fullName: users.fullName, department: departments.name })
      .from(users)
      .innerJoin(departments, eq(users.departmentId, departments.id))
      .orderBy(asc(users.fullName), asc(users.id));

    return Response.json(employees, { headers });
  } catch {
    console.error("Upit za listu zaposlenih nije uspeo.");
    return Response.json(
      { error: "Nije moguće učitati zaposlene." },
      { status: 500, headers },
    );
  }
}
