import { isSyncTable, SYNC_LIMITS, SYNC_TABLES, type SyncTable } from "@/lib/constants";
import type { SyncChange } from "@/lib/types";
import { clock } from "./clock";
import { ApiError, apiRequest, getCloud, type CloudAccount } from "./cloud";
import { getDb, getMeta, setMeta, syncTables } from "./db";
import { onLocalChange } from "./repo";

export type SyncStatus = "disabled" | "idle" | "syncing" | "offline" | "error" | "auth";

export interface SyncState {
  status: SyncStatus;
  lastSync: number | null;
  pending: number;
  error: string | null;
  progress: string | null;
}

interface PushResponse {
  ok: boolean;
  serverTime: number;
}

interface PullResponse {
  changes: SyncChange[];
  cursor: number;
  hasMore: boolean;
  serverTime: number;
}

function toChange(tbl: SyncTable, record: Record<string, unknown>): SyncChange {
  const data = { ...record };
  delete data.dirty;
  return { tbl, id: String(record.id), updatedAt: Number(record.updatedAt), deleted: record.deleted === 1, data };
}

/** Pending local changes, split into request-sized batches. Oversized records are skipped. */
export async function collectBatches(): Promise<{ batches: SyncChange[][]; skipped: number }> {
  const db = getDb();
  const batches: SyncChange[][] = [];
  let current: SyncChange[] = [];
  let bytes = 0;
  let skipped = 0;
  for (const tbl of SYNC_TABLES) {
    const rows = (await db[tbl].where("dirty").equals(1).toArray()) as unknown as Record<string, unknown>[];
    for (const row of rows) {
      const change = toChange(tbl, row);
      const size = JSON.stringify(change).length;
      if (size > SYNC_LIMITS.recordMaxBytes) {
        skipped++;
        continue;
      }
      if (current.length >= SYNC_LIMITS.pushMaxRecords || (current.length > 0 && bytes + size > SYNC_LIMITS.pushMaxBytes)) {
        batches.push(current);
        current = [];
        bytes = 0;
      }
      current.push(change);
      bytes += size;
    }
  }
  if (current.length) batches.push(current);
  return { batches, skipped };
}

/** After a successful push: clear `dirty` only where the record was not edited meanwhile. */
export async function markPushed(batch: SyncChange[]): Promise<void> {
  const db = getDb();
  await db.transaction("rw", syncTables(db), async () => {
    for (const c of batch) {
      if (!isSyncTable(c.tbl)) continue;
      const t = db[c.tbl];
      const cur = await t.get(c.id);
      if (cur && cur.dirty === 1 && cur.updatedAt === c.updatedAt) await t.update(c.id, { dirty: 0 } as never);
    }
  });
}

/** Applies remote changes with last-write-wins; newer unsent local edits are kept. */
export async function applyRemote(changes: SyncChange[], cursor: number): Promise<number> {
  const db = getDb();
  let applied = 0;
  await db.transaction("rw", [...syncTables(db), db.meta], async () => {
    for (const c of changes) {
      if (!isSyncTable(c.tbl) || typeof c.id !== "string") continue;
      const t = db[c.tbl];
      const local = (await t.get(c.id)) as { dirty?: number; updatedAt?: number } | undefined;
      if (local && local.dirty === 1 && (local.updatedAt ?? 0) > c.updatedAt) continue;
      await t.put({ ...(c.data ?? {}), id: c.id, updatedAt: c.updatedAt, deleted: c.deleted ? 1 : 0, dirty: 0 } as never);
      applied++;
    }
    await db.meta.put({ key: "cursor", value: cursor });
  });
  return applied;
}

export async function countPending(): Promise<number> {
  const db = getDb();
  let n = 0;
  for (const t of SYNC_TABLES) n += await db[t].where("dirty").equals(1).count();
  return n;
}

function updateClock(serverTime: number, sentAt: number) {
  const receivedAt = Date.now();
  if (Number.isFinite(serverTime)) clock.setOffset(serverTime - Math.round((sentAt + receivedAt) / 2));
}

async function push(cloud: CloudAccount, report: (msg: string) => void): Promise<void> {
  const { batches } = await collectBatches();
  let sent = 0;
  const total = batches.reduce((n, b) => n + b.length, 0);
  for (const batch of batches) {
    const sentAt = Date.now();
    const res = await apiRequest<PushResponse>(cloud.apiUrl, "/api/sync", { method: "POST", token: cloud.token, body: { changes: batch }, timeoutMs: 90_000 });
    updateClock(res.serverTime, sentAt);
    await markPushed(batch);
    sent += batch.length;
    if (total > 50) report(`আপলোড হচ্ছে… ${sent}/${total}`);
  }
}

async function pull(cloud: CloudAccount, report: (msg: string) => void): Promise<void> {
  let cursor = await getMeta<number>("cursor", 0);
  let received = 0;
  for (let page = 0; page < 100_000; page++) {
    const sentAt = Date.now();
    const res = await apiRequest<PullResponse>(cloud.apiUrl, `/api/sync?since=${encodeURIComponent(String(cursor))}&limit=${SYNC_LIMITS.pullPageSize}`, { token: cloud.token, timeoutMs: 90_000 });
    updateClock(res.serverTime, sentAt);
    if (!Array.isArray(res.changes) || typeof res.cursor !== "number") throw new ApiError("সার্ভার থেকে ভুল ডাটা এসেছে", 500);
    await applyRemote(res.changes, res.cursor);
    received += res.changes.length;
    if (received > 50) report(`ডাউনলোড হচ্ছে… ${received}`);
    if (!res.hasMore || res.cursor <= cursor) break;
    cursor = res.cursor;
  }
}

type Listener = (s: SyncState) => void;

const AUTO_INTERVAL_MS = 2 * 60 * 1000;
const CHANGE_DEBOUNCE_MS = 4000;

/** Background sync: on start, on local changes, when the network returns and periodically. */
export class SyncEngine {
  state: SyncState = { status: "disabled", lastSync: null, pending: 0, error: null, progress: null };
  private listeners = new Set<Listener>();
  private running: Promise<void> | null = null;
  private again = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private interval: ReturnType<typeof setInterval> | null = null;
  private failures = 0;
  private cleanup: (() => void)[] = [];

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    fn(this.state);
    return () => this.listeners.delete(fn);
  }

  private set(patch: Partial<SyncState>) {
    this.state = { ...this.state, ...patch };
    for (const fn of this.listeners) fn(this.state);
  }

  async start(): Promise<void> {
    if (this.interval) return;
    const lastSync = await getMeta<number | null>("lastSync", null);
    this.set({ lastSync, pending: await countPending() });
    this.cleanup.push(
      onLocalChange(() => {
        void countPending().then((pending) => this.set({ pending }));
        this.request(CHANGE_DEBOUNCE_MS);
      }),
    );
    if (typeof window !== "undefined") {
      const online = () => this.request(500);
      const visible = () => {
        if (document.visibilityState === "visible") this.request(1000);
      };
      window.addEventListener("online", online);
      document.addEventListener("visibilitychange", visible);
      this.cleanup.push(() => window.removeEventListener("online", online));
      this.cleanup.push(() => document.removeEventListener("visibilitychange", visible));
    }
    this.interval = setInterval(() => {
      if (this.state.status !== "auth") this.request(0);
    }, AUTO_INTERVAL_MS);
    this.request(300);
  }

  stop() {
    if (this.interval) clearInterval(this.interval);
    if (this.timer) clearTimeout(this.timer);
    this.interval = null;
    this.timer = null;
    for (const fn of this.cleanup.splice(0)) fn();
  }

  /** Schedule a sync after `delay` ms (debounced). */
  request(delay = 0) {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.syncNow().catch(() => undefined);
    }, delay);
  }

  /** Runs a sync now; if one is running, another pass follows it. Resolves when done. */
  syncNow(): Promise<void> {
    if (this.running) {
      this.again = true;
      return this.running;
    }
    this.running = (async () => {
      try {
        do {
          this.again = false;
          await this.runOnce();
        } while (this.again);
      } finally {
        this.running = null;
      }
    })();
    return this.running;
  }

  private async runOnce(): Promise<void> {
    const cloud = await getCloud();
    const pending = await countPending();
    if (!cloud) {
      this.set({ status: "disabled", pending, error: null, progress: null });
      return;
    }
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      this.set({ status: "offline", pending, progress: null });
      return;
    }
    this.set({ status: "syncing", pending, error: null });
    const report = (progress: string) => this.set({ progress });
    try {
      await push(cloud, report);
      await pull(cloud, report);
      const now = Date.now();
      await setMeta("lastSync", now);
      this.failures = 0;
      this.set({ status: "idle", lastSync: now, error: null, progress: null, pending: await countPending() });
    } catch (err) {
      const e = err instanceof ApiError ? err : new ApiError(err instanceof Error ? err.message : String(err), 500);
      this.failures++;
      const status: SyncStatus = e.status === 401 ? "auth" : e.isNetwork ? "offline" : "error";
      this.set({ status, error: e.message, progress: null, pending: await countPending() });
      if (status !== "auth") {
        const backoff = Math.min(5 * 60_000, 15_000 * 2 ** Math.min(this.failures - 1, 5));
        this.request(backoff);
      }
      throw e;
    }
  }
}

let engine: SyncEngine | null = null;

export function getSyncEngine(): SyncEngine {
  if (!engine) engine = new SyncEngine();
  return engine;
}
