import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { migrate, type Database, type Queryable } from "./schema";

/** Real Postgres (WASM) behind the same interface the server uses. Used by `npm run dev` and the tests. */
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
 * Built-in database for `npm run dev` when DATABASE_URL is not set, kept in .data/dev-db
 * (gitignored) so it survives restarts. Lets the web app's cloud backup and the website work
 * on one computer without Vercel or Postgres. Never used in production.
 */
export async function openDevDatabase(dir = process.env.DEV_DATABASE_DIR || join(process.cwd(), ".data", "dev-db")): Promise<Database> {
  mkdirSync(dir, { recursive: true });
  const pg = new PGlite(dir);
  const db = pgliteDatabase(pg);
  try {
    await migrate(db);
  } catch (err) {
    await pg.close().catch(() => undefined);
    throw err;
  }
  console.info(`[db] DATABASE_URL নেই, তাই লোকাল ডেভ ডাটাবেস চালু হয়েছে: ${dir}`);
  return db;
}
