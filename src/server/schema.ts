export interface Queryable {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<{ rows: T[] }>;
}

export interface Database extends Queryable {
  transaction<T>(fn: (q: Queryable) => Promise<T>): Promise<T>;
}

const MIGRATION_LOCK = 72450131;

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS accounts (
     id text PRIMARY KEY,
     email text NOT NULL UNIQUE,
     school_name text NOT NULL,
     password_hash text NOT NULL,
     created_at timestamptz NOT NULL DEFAULT now()
   )`,
  `CREATE SEQUENCE IF NOT EXISTS sync_seq`,
  `CREATE TABLE IF NOT EXISTS records (
     account_id text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
     tbl text NOT NULL,
     id text NOT NULL,
     data jsonb NOT NULL,
     updated_at bigint NOT NULL,
     deleted boolean NOT NULL DEFAULT false,
     seq bigint NOT NULL DEFAULT nextval('sync_seq'),
     PRIMARY KEY (account_id, tbl, id)
   )`,
  `CREATE INDEX IF NOT EXISTS records_account_seq ON records (account_id, seq)`,
];

/** Idempotent; safe when several server instances start at once. */
export async function migrate(db: Database): Promise<void> {
  await db.transaction(async (q) => {
    await q.query(`SELECT pg_advisory_xact_lock(${MIGRATION_LOCK})`);
    for (const stmt of SCHEMA) await q.query(stmt);
  });
}
