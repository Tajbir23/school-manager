import Dexie, { type Table } from "dexie";
import { SYNC_TABLES, type SyncTable } from "@/lib/constants";
import type { TableTypes } from "@/lib/types";

export interface MetaRow {
  key: string;
  value: unknown;
}

export type SchoolDB = Dexie & { [K in SyncTable]: Table<TableTypes[K], string> } & { meta: Table<MetaRow, string> };

export const DB_NAME = "school-manager";

export function createDb(name = DB_NAME): SchoolDB {
  const db = new Dexie(name) as SchoolDB;
  db.version(1).stores({
    school: "id, dirty",
    users: "id, username, dirty",
    classes: "id, dirty",
    subjects: "id, classId, dirty",
    students: "id, classId, status, dirty",
    staff: "id, dirty",
    attendance: "id, date, classId, dirty",
    feeHeads: "id, dirty",
    payments: "id, studentId, date, dirty",
    exams: "id, dirty",
    marks: "id, examId, studentId, dirty",
    transactions: "id, date, dirty",
    notices: "id, dirty",
    meta: "key",
  });
  db.version(2).stores({ roles: "id, dirty" });
  db.version(3).stores({ posts: "id, dirty", postImages: "id, postId, dirty" });
  return db;
}

let instance: SchoolDB | null = null;

/** The app-wide local database (IndexedDB). */
export function getDb(): SchoolDB {
  if (!instance) instance = createDb();
  return instance;
}

/** Tests swap in their own database. */
export function setDbForTests(db: SchoolDB | null) {
  instance = db;
}

export function syncTables(db: SchoolDB) {
  return SYNC_TABLES.map((t) => db[t] as Table<TableTypes[SyncTable], string>);
}

export async function getMeta<T>(key: string, fallback: T): Promise<T> {
  const row = await getDb().meta.get(key);
  return row === undefined ? fallback : (row.value as T);
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  await getDb().meta.put({ key, value });
}

export async function deleteMeta(key: string): Promise<void> {
  await getDb().meta.delete(key);
}
