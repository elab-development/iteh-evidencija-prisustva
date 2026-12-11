export function getDatabaseCredentials() {
  const { POSTGRES_DB, POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_PORT } = process.env;

  if (!POSTGRES_DB || !POSTGRES_USER || !POSTGRES_PASSWORD) {
    return undefined;
  }

  return {
    host: "127.0.0.1",
    port: Number(POSTGRES_PORT || "5433"),
    database: POSTGRES_DB,
    user: POSTGRES_USER,
    password: POSTGRES_PASSWORD,
  };
}
