import "dotenv/config";
import { defineConfig } from "drizzle-kit";
import { getDatabaseCredentials } from "./db/config";

const dbCredentials = getDatabaseCredentials();

export default defineConfig({
  dialect: "postgresql",
  schema: "./db/schema.ts",
  out: "./drizzle",
  ...(dbCredentials ? { dbCredentials } : {}),
});
