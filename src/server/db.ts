import "server-only";
import { join } from "node:path";
import { Pool } from "pg";
import { dataDir, isServerless } from "./datadir";
import { migrate, type Database, type Queryable } from "./schema";

declare global {
  var __smDb: Promise<Database> | undefined;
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

/**
 * Where the website and the apps' cloud backup keep their data: Postgres from DATABASE_URL, or the
 * built-in database in the server's own data folder (VPS, or `npm run dev` on a PC). Serverless
 * hosts (Vercel) have no lasting disk, so there DATABASE_URL is required.
 */
export function hasDatabase(): boolean {
  return !!process.env.DATABASE_URL || !isServerless();
}

/** Shared database handle (one per server instance) with migrations applied once. */
export function getDb(): Promise<Database> {
  // Stored before anything is awaited, so parallel requests never open the database twice.
  if (!globalThis.__smDb) {
    const opening = openDatabase();
    globalThis.__smDb = opening;
    opening.catch(() => {
      if (globalThis.__smDb === opening) globalThis.__smDb = undefined;
    });
  }
  return globalThis.__smDb;
}

async function openDatabase(): Promise<Database> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const pool = new Pool({ connectionString: url, max: 5, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 10_000 });
    pool.on("error", () => undefined);
    const db = createPgDatabase(pool);
    try {
      await migrate(db);
    } catch (err) {
      void pool.end().catch(() => undefined);
      throw err;
    }
    return db;
  }
  if (isServerless()) throw new ServerConfigError("DATABASE_URL সেট করা নেই");
  const dir = process.env.DATABASE_DIR?.trim() || join(/*turbopackIgnore: true*/ dataDir(), process.env.NODE_ENV === "development" ? "dev-db" : "db");
  const { openLocalDatabase } = await import("./localdb");
  return openLocalDatabase(dir);
}
