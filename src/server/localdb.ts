import { mkdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { migrate, type Database, type Queryable } from "./schema";

/** Real Postgres (WASM) behind the same interface the server uses. Also used by the tests. */
export function pgliteDatabase(pg = new PGlite()): Database & { pg: PGlite } {
  const wrap = (q: { query: PGlite["query"] }): Queryable => ({
    async query<T>(text: string, params?: unknown[]) {
      const res = await q.query<T>(text, params as unknown[]);
      return { rows: res.rows };
    },
  });
  return {
    pg,
    ...wrap(pg),
    transaction: <T,>(fn: (q: Queryable) => Promise<T>) => pg.transaction((tx) => fn(wrap(tx))) as Promise<T>,
  };
}

/**
 * Built-in database used when DATABASE_URL is not set: Postgres (WASM) stored in a folder on the
 * same machine — `.data/db` on a VPS, `.data/dev-db` under `npm run dev` (both gitignored, kept
 * across restarts). One server process opens it; back it up by copying the folder.
 */
export async function openLocalDatabase(dir: string): Promise<Database> {
  mkdirSync(/*turbopackIgnore: true*/ dir, { recursive: true });
  const pg = new PGlite(/*turbopackIgnore: true*/ dir);
  const db = pgliteDatabase(pg);
  try {
    await migrate(db);
  } catch (err) {
    await pg.close().catch(() => undefined);
    throw err;
  }
  console.info(`[db] সার্ভারের নিজস্ব ডাটাবেস: ${dir}`);
  return db;
}
