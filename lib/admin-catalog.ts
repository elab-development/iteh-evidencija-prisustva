import { eq, sql } from "drizzle-orm";
import { getDatabase } from "../db/client";
import { activities, departments } from "../db/schema";
import { adminError, adminJson } from "./admin-api";

export async function saveCatalogItem(request: Request, resource: string, id?: string) {
  if (resource !== "departments" && resource !== "activities") {
    return adminError("Nepoznata vrsta podataka.", 404);
  }

  const input: unknown = await request.json().catch(() => null);
  if (!input || typeof input !== "object" || !("name" in input) || typeof input.name !== "string") {
    return adminError("Unesite naziv.", 400);
  }
  const name = input.name.trim();
  if (!name || name.length > 100) {
    return adminError("Naziv mora imati od 1 do 100 znakova.", 400);
  }

  let description: string | null | undefined;
  if (resource === "activities" && "description" in input) {
    if (input.description !== null && typeof input.description !== "string") {
      return adminError("Opis mora biti tekst ili null.", 400);
    }
    description = input.description?.trim() || null;
    if (description && description.length > 1000) {
      return adminError("Opis može imati najviše 1000 znakova.", 400);
    }
  }

  const table = resource === "departments" ? departments : activities;
  const duplicateMessage = resource === "departments"
    ? "Odeljenje sa tim nazivom već postoji."
    : "Aktivnost sa tim nazivom već postoji.";

  try {
    return await getDatabase().transaction(async (tx) => {
      // Serialize catalog edits so simultaneous requests cannot bypass the case-insensitive check.
      await tx.execute(sql`select pg_advisory_xact_lock(95721, ${resource === "departments" ? 1 : 2}::integer)`);
      const [duplicate] = await tx.select({ id: table.id }).from(table).where(sql`
        lower(btrim(${table.name})) = lower(${name}) ${id ? sql`and ${table.id} <> ${id}` : sql``}
      `).limit(1);
      if (duplicate) return adminError(duplicateMessage, 409);

      if (resource === "departments") {
        const [item] = id
          ? await tx.update(departments).set({ name }).where(eq(departments.id, id)).returning()
          : await tx.insert(departments).values({ name }).returning();
        return item ? adminJson(item, id ? 200 : 201) : adminError("Odeljenje nije pronađeno.", 404);
      }

      const values = { name, description };
      const [item] = id
        ? await tx.update(activities).set(values).where(eq(activities.id, id)).returning()
        : await tx.insert(activities).values(values).returning();
      return item ? adminJson(item, id ? 200 : 201) : adminError("Aktivnost nije pronađena.", 404);
    });
  } catch (error) {
    const cause = error instanceof Error && error.cause ? error.cause : error;
    if (cause && typeof cause === "object" && "code" in cause && cause.code === "23505") {
      return adminError(duplicateMessage, 409);
    }
    throw error;
  }
}
