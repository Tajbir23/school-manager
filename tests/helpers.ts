import { PGlite } from "@electric-sql/pglite";
import type { Database, Queryable } from "@/server/schema";

/** Real Postgres (WASM) behind the same interface the server uses. */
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
