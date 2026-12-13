import { isSyncTable, SYNC_TABLES } from "@/lib/constants";
import { getDb, syncTables } from "./db";

export const BACKUP_APP = "school-manager-bd";
export const BACKUP_VERSION = 1;

export interface BackupFile {
  app: string;
  version: number;
  exportedAt: string;
  tables: Record<string, Record<string, unknown>[]>;
}

/** Everything in the local database (tombstones included, so deletions survive a restore). */
export async function exportBackup(): Promise<BackupFile> {
  const db = getDb();
  const tables: BackupFile["tables"] = {};
  for (const t of SYNC_TABLES) {
    const rows = (await db[t].toArray()) as unknown as Record<string, unknown>[];
    tables[t] = rows.map((r) => {
      const copy = { ...r };
      delete copy.dirty;
      return copy;
    });
  }
  return { app: BACKUP_APP, version: BACKUP_VERSION, exportedAt: new Date().toISOString(), tables };
}

export function parseBackup(text: string): BackupFile {
  let data: unknown;
  try {
    data = JSON.parse(text.replace(/^﻿/, ""));
  } catch {
    throw new Error("ফাইলটি সঠিক ব্যাকআপ ফাইল নয় (JSON পড়া যায়নি)");
  }
  const b = data as Partial<BackupFile>;
  if (!b || b.app !== BACKUP_APP || typeof b.tables !== "object" || b.tables === null) throw new Error("এটি এই সফটওয়্যারের ব্যাকআপ ফাইল নয়");
  if (typeof b.version !== "number" || b.version > BACKUP_VERSION) throw new Error("ব্যাকআপ ফাইলটি নতুন সংস্করণের — আগে অ্যাপ আপডেট করুন");
  return b as BackupFile;
}

/**
 * Merges a backup into the local database: a record is taken from the file only when it is
 * newer than (or missing from) the local copy. Imported records are queued for cloud backup.
 */
export async function importBackup(backup: BackupFile): Promise<{ added: number; updated: number; skipped: number }> {
  const db = getDb();
  let added = 0;
  let updated = 0;
  let skipped = 0;
  await db.transaction("rw", syncTables(db), async () => {
    for (const [tbl, rows] of Object.entries(backup.tables)) {
      if (!isSyncTable(tbl) || !Array.isArray(rows)) continue;
      const t = db[tbl];
      for (const row of rows) {
        if (!row || typeof row !== "object" || typeof row.id !== "string" || typeof row.updatedAt !== "number") {
          skipped++;
          continue;
        }
        const local = (await t.get(row.id)) as { updatedAt: number } | undefined;
        if (local && local.updatedAt >= row.updatedAt) {
          skipped++;
          continue;
        }
        await t.put({ ...row, deleted: row.deleted ? 1 : 0, dirty: 1 } as never);
        if (local) updated++;
        else added++;
      }
    }
  });
  return { added, updated, skipped };
}

/** Permanently removes the local database on this device. */
export async function eraseLocalData(): Promise<void> {
  const db = getDb();
  db.close();
  await db.delete();
  try {
    window.localStorage.clear();
  } catch {
    /* ignore */
  }
}
