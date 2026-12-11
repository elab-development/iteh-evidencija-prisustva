import "dotenv/config";
import { defineConfig } from "drizzle-kit";

const { POSTGRES_DB, POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_PORT } = process.env;

export default defineConfig({
  dialect: "postgresql",
  schema: "./db/schema.ts",
  out: "./drizzle",
  ...(POSTGRES_DB && POSTGRES_USER && POSTGRES_PASSWORD
    ? {
        dbCredentials: {
          host: "127.0.0.1",
          port: Number(POSTGRES_PORT || "5433"),
          database: POSTGRES_DB,
          user: POSTGRES_USER,
          password: POSTGRES_PASSWORD,
        },
      }
    : {}),
});
