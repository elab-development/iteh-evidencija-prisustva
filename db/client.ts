import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { getDatabaseCredentials } from "./config";

let client: ReturnType<typeof postgres> | undefined;

export function getDatabase() {
  if (!client) {
    const credentials = getDatabaseCredentials();

    if (!credentials) {
      throw new Error("Nedostaje konfiguracija PostgreSQL baze.");
    }

    client = postgres({ ...credentials, connect_timeout: 5, idle_timeout: 30 });
  }

  return drizzle(client);
}

export async function closeDatabase() {
  await client?.end();
  client = undefined;
}
