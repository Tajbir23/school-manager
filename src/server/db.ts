import "server-only";
import { Pool } from "pg";
import { migrate, type Database, type Queryable } from "./schema";

declare global {
  var __smDatabase: { db: Database; ready: Promise<void> } | undefined;
}

function createPgDatabase(pool: Pool): Database {
  return {
    async query<T>(text: string, params?: unknown[]) {
      const res = await pool.query(text, params as unknown[]);
      return { rows: res.rows as T[] };
    },
    async transaction<T>(fn: (q: Queryable) => Promise<T>): Promise<T> {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const q: Queryable = {
          async query<R>(text: string, params?: unknown[]) {
            const res = await client.query(text, params as unknown[]);
            return { rows: res.rows as R[] };
          },
        };
        const result = await fn(q);
        await client.query("COMMIT");
        return result;
      } catch (err) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw err;
      } finally {
        client.release();
      }
    },
  };
}

export class ServerConfigError extends Error {}

/** Shared database handle (one pool per server instance) with migrations applied once. */
export async function getDb(): Promise<Database> {
  if (!globalThis.__smDatabase) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new ServerConfigError("DATABASE_URL সেট করা নেই");
    const pool = new Pool({ connectionString: url, max: 5, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 10_000 });
    pool.on("error", () => undefined);
    const db = createPgDatabase(pool);
    const ready = migrate(db);
    globalThis.__smDatabase = { db, ready };
    ready.catch(() => {
      globalThis.__smDatabase = undefined;
      void pool.end().catch(() => undefined);
    });
  }
  await globalThis.__smDatabase.ready;
  return globalThis.__smDatabase.db;
}
