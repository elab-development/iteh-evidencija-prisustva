import { eq } from "drizzle-orm";
import { getDatabase } from "../../../../../db/client";
import { departments, users } from "../../../../../db/schema";
import { adminError, adminJson, uuidPattern, withAdmin } from "../../../../../lib/admin-api";
import { saveCatalogItem } from "../../../../../lib/admin-catalog";

export async function PATCH(request: Request, context: RouteContext<"/api/admin/[resource]/[id]">) {
  return withAdmin(request, async () => {
    const { resource, id } = await context.params;
    if (!uuidPattern.test(id)) return adminError("Identifikator nije ispravan.", 400);

    if (resource !== "employees") return saveCatalogItem(request, resource, id);

    const input: unknown = await request.json().catch(() => null);
    if (!input || typeof input !== "object" || !("departmentId" in input) ||
        typeof input.departmentId !== "string" || !uuidPattern.test(input.departmentId)) {
      return adminError("Izaberite ispravno odeljenje.", 400);
    }

    const { departmentId } = input;
    return getDatabase().transaction(async (tx) => {
      const [department] = await tx.select({ id: departments.id }).from(departments)
        .where(eq(departments.id, departmentId)).for("key share");
      if (!department) return adminError("Odeljenje nije pronađeno.", 404);

      const [employee] = await tx.update(users).set({ departmentId })
        .where(eq(users.id, id))
        .returning({ id: users.id, departmentId: users.departmentId });
      return employee ? adminJson(employee) : adminError("Zaposleni nije pronađen.", 404);
    });
  });
}
