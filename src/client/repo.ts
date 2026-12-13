import type { Table } from "dexie";
import type { SyncTable } from "@/lib/constants";
import type { SyncFields, TableTypes } from "@/lib/types";
import { clock } from "./clock";
import { getDb } from "./db";
import { newId } from "./ids";

type Listener = () => void;
const listeners = new Set<Listener>();

/** Called after every local write (the sync engine listens to push soon after). */
export function onLocalChange(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit() {
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      /* listener errors must not break saving */
    }
  }
}

function table<K extends SyncTable>(name: K): Table<TableTypes[K], string> {
  return getDb()[name] as unknown as Table<TableTypes[K], string>;
}

export type Draft<K extends SyncTable> = Partial<Omit<TableTypes[K], keyof SyncFields>> & { id?: string };

function stamp(prevUpdatedAt: number | undefined): number {
  return Math.max(clock.now(), (prevUpdatedAt ?? 0) + 1);
}

/** Insert or update (merging into the existing record). Returns the id. */
export async function save<K extends SyncTable>(name: K, draft: Draft<K>): Promise<string> {
  const [id] = await saveMany(name, [draft]);
  return id;
}

export async function saveMany<K extends SyncTable>(name: K, drafts: Draft<K>[]): Promise<string[]> {
  const t = table(name);
  const ids: string[] = [];
  await getDb().transaction("rw", t, async () => {
    for (const draft of drafts) {
      const id = draft.id || newId();
      const prev = await t.get(id);
      const record = { ...(prev ?? {}), ...draft, id, updatedAt: stamp(prev?.updatedAt), deleted: 0, dirty: 1 } as TableTypes[K];
      await t.put(record);
      ids.push(id);
    }
  });
  emit();
  return ids;
}

/** Soft delete (kept as a tombstone so the deletion syncs to other devices). */
export async function remove<K extends SyncTable>(name: K, id: string): Promise<void> {
  await removeMany(name, [id]);
}

/** `clear` overwrites fields of the tombstone, e.g. to drop a deleted picture's data. */
export async function removeMany<K extends SyncTable>(name: K, ids: string[], clear?: Draft<K>): Promise<void> {
  const t = table(name);
  await getDb().transaction("rw", t, async () => {
    for (const id of ids) {
      const prev = await t.get(id);
      if (!prev || prev.deleted) continue;
      await t.put({ ...prev, ...clear, id, updatedAt: stamp(prev.updatedAt), deleted: 1, dirty: 1 } as TableTypes[K]);
    }
  });
  emit();
}

/** All non-deleted rows of a table. */
export async function all<K extends SyncTable>(name: K): Promise<TableTypes[K][]> {
  return table(name).filter((r) => !r.deleted).toArray();
}

export async function get<K extends SyncTable>(name: K, id: string | null | undefined): Promise<TableTypes[K] | undefined> {
  if (!id) return undefined;
  const r = await table(name).get(id);
  return r && !r.deleted ? r : undefined;
}
