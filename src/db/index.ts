import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL is required");
}

const globalForDb = globalThis as typeof globalThis & {
  __arenaNextJsPostgresqlPool?: Pool;
};

const isLocal = /localhost|127\.0\.0\.1/.test(databaseUrl);
const hasSslMode = /[?&]sslmode=/i.test(databaseUrl);

function createPool() {
  const p = new Pool({
    connectionString: databaseUrl,
    max: 3,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
    allowExitOnIdle: true,
    ...(!isLocal && !hasSslMode ? { ssl: { rejectUnauthorized: false } } : {}),
  });
  p.on("error", (err) => {
    console.error("[db:pool]", err);
  });
  return p;
}

export const pool = globalForDb.__arenaNextJsPostgresqlPool ?? createPool();

// Cache on globalThis in all environments (including production) so a warm
// serverless container reuses a single pool across module evaluations.
globalForDb.__arenaNextJsPostgresqlPool = pool;

export const db = drizzle(pool);

/** Runs async query factories with bounded concurrency to avoid saturating serverless DB pools. */
export async function batchQueries<T extends readonly (() => Promise<unknown>)[]>(
  tasks: T,
  concurrency = 3,
): Promise<{ -readonly [K in keyof T]: Awaited<ReturnType<T[K]>> }> {
  const results = new Array(tasks.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(concurrency, tasks.length) }, async () => {
    while (next < tasks.length) {
      const idx = next++;
      results[idx] = await tasks[idx]();
    }
  });
  await Promise.all(workers);
  return results as { -readonly [K in keyof T]: Awaited<ReturnType<T[K]>> };
}
