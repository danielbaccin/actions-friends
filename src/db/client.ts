import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "./schema";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is not configured. Check your .env.local file.");
}

const globalForPostgres = globalThis as unknown as {
  postgresPool?: Pool;
};

const pool = globalForPostgres.postgresPool ?? new Pool({
  connectionString,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

if (process.env.NODE_ENV !== "production") {
  globalForPostgres.postgresPool = pool;
}

export const db = drizzle(pool, { schema });
export { pool };
