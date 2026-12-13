import { isSyncTable, SYNC_LIMITS } from "@/lib/constants";
import type { SyncChange } from "@/lib/types";
import type { Database } from "./schema";

export class SyncInputError extends Error {}

const MAX_FUTURE_MS = 60_000;

/** Validates and normalises an incoming batch. Keeps only the newest version of duplicate keys. */
export function validateChanges(input: unknown, serverNow = Date.now()): SyncChange[] {
  if (!Array.isArray(input)) throw new SyncInputError("changes must be an array");
  if (input.length > SYNC_LIMITS.pushMaxRecords * 2) throw new SyncInputError("too many changes in one request");
  const byKey = new Map<string, SyncChange>();
  for (const raw of input) {
    if (!raw || typeof raw !== "object") throw new SyncInputError("invalid change");
    const c = raw as Record<string, unknown>;
    if (!isSyncTable(c.tbl)) throw new SyncInputError(`unknown table: ${String(c.tbl)}`);
    if (typeof c.id !== "string" || c.id.length === 0 || c.id.length > 120) throw new SyncInputError("invalid id");
    if (typeof c.updatedAt !== "number" || !Number.isFinite(c.updatedAt) || c.updatedAt <= 0) throw new SyncInputError("invalid updatedAt");
    if (!c.data || typeof c.data !== "object" || Array.isArray(c.data)) throw new SyncInputError("invalid data");
    const data = { ...(c.data as Record<string, unknown>) };
    delete data.dirty;
    if (JSON.stringify(data).length > SYNC_LIMITS.recordMaxBytes) throw new SyncInputError("record too large");
    const change: SyncChange = {
      tbl: c.tbl,
      id: c.id,
      // A device with a clock far in the future must not win every conflict forever.
      updatedAt: Math.min(Math.trunc(c.updatedAt), serverNow + MAX_FUTURE_MS),
      deleted: c.deleted === true || c.deleted === 1,
      data,
    };
    const key = `${change.tbl}\u0000${change.id}`;
    const prev = byKey.get(key);
    if (!prev || prev.updatedAt <= change.updatedAt) byKey.set(key, change);
  }
  return [...byKey.values()];
}

/**
 * Stores changes with last-write-wins. Pushes for one account are serialised with an
 * advisory lock so `seq` values become visible in order (pull cursors never skip rows).
 */
export async function pushChanges(db: Database, accountId: string, changes: SyncChange[]): Promise<number> {
  if (changes.length === 0) return 0;
  return db.transaction(async (q) => {
    await q.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [accountId]);
    let written = 0;
    const chunkSize = 100;
    for (let i = 0; i < changes.length; i += chunkSize) {
      const chunk = changes.slice(i, i + chunkSize);
      const params: unknown[] = [accountId];
      const values = chunk.map((c) => {
        params.push(c.tbl, c.id, JSON.stringify(c.data), c.updatedAt, c.deleted);
        const n = params.length;
        return `($1, $${n - 4}, $${n - 3}, $${n - 2}::jsonb, $${n - 1}, $${n})`;
      });
      const res = await q.query<{ id: string }>(
        `INSERT INTO records (account_id, tbl, id, data, updated_at, deleted)
         VALUES ${values.join(", ")}
         ON CONFLICT (account_id, tbl, id) DO UPDATE
           SET data = EXCLUDED.data, updated_at = EXCLUDED.updated_at, deleted = EXCLUDED.deleted, seq = nextval('sync_seq')
           WHERE records.updated_at < EXCLUDED.updated_at
         RETURNING id`,
        params,
      );
      written += res.rows.length;
    }
    return written;
  });
}

export interface PullResult {
  changes: SyncChange[];
  cursor: number;
  hasMore: boolean;
}

/**
 * Changes after a cursor, at most `limit` records and about `maxBytes` of data (pictures are large),
 * but always at least one record.
 */
export async function pullChanges(db: Database, accountId: string, since: number, limit: number = SYNC_LIMITS.pullPageSize, maxBytes: number = SYNC_LIMITS.pullMaxBytes): Promise<PullResult> {
  const lim = Math.max(1, Math.min(SYNC_LIMITS.pullPageSize, Math.trunc(limit) || SYNC_LIMITS.pullPageSize));
  const after = Number.isFinite(since) && since > 0 ? Math.trunc(since) : 0;
  const res = await db.query<{ tbl: string; id: string; data: unknown; updated_at: string | number | bigint; deleted: boolean; seq: string | number | bigint; running: string | number | bigint }>(
    `SELECT tbl, id, data, updated_at, deleted, seq, running FROM (
       SELECT tbl, id, data, updated_at, deleted, seq, pg_column_size(data) AS size, sum(pg_column_size(data)) OVER (ORDER BY seq) AS running
       FROM records WHERE account_id = $1 AND seq > $2 ORDER BY seq LIMIT $3
     ) page
     WHERE running - size < $4
     ORDER BY seq`,
    [accountId, after, lim, Math.max(1, Math.trunc(maxBytes))],
  );
  const changes = res.rows.map((r) => ({
    tbl: r.tbl,
    id: r.id,
    updatedAt: Number(r.updated_at),
    deleted: !!r.deleted,
    data: (typeof r.data === "string" ? JSON.parse(r.data) : r.data) as Record<string, unknown>,
  }));
  const last = res.rows[res.rows.length - 1];
  // A page cut short by size has more after it (a rare extra request when it ended exactly there).
  const full = res.rows.length === lim || (!!last && Number(last.running) >= maxBytes);
  return { changes, cursor: last ? Number(last.seq) : after, hasMore: full };
}
