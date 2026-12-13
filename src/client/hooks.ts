"use client";

import type { Table } from "dexie";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useMemo, useState } from "react";
import type { SyncTable } from "@/lib/constants";
import { compareText } from "@/lib/bn";
import type { ClassRoom, School, Student, Subject, TableTypes } from "@/lib/types";
import { getDb } from "./db";
import { getSyncEngine, type SyncState } from "./sync";

function typedTable<K extends SyncTable>(name: K): Table<TableTypes[K], string> {
  return getDb()[name] as unknown as Table<TableTypes[K], string>;
}

/** All non-deleted rows of a table (live). `undefined` while loading. */
export function useTable<K extends SyncTable>(name: K): TableTypes[K][] | undefined {
  return useLiveQuery(() => typedTable(name).filter((r) => !r.deleted).toArray(), [name]);
}

export function useRecord<K extends SyncTable>(name: K, id: string | null | undefined): TableTypes[K] | null | undefined {
  return useLiveQuery(async () => {
    if (!id) return null;
    const r = await typedTable(name).get(id);
    return r && !r.deleted ? r : null;
  }, [name, id]);
}

export function useSchool(): School | null | undefined {
  return useRecord("school", "school");
}

export function useClasses(): ClassRoom[] | undefined {
  const rows = useTable("classes");
  return useMemo(() => rows?.slice().sort((a, b) => a.order - b.order || compareText(a.name, b.name)), [rows]);
}

export function useClassMap(): Map<string, ClassRoom> {
  const rows = useClasses();
  return useMemo(() => new Map((rows ?? []).map((c) => [c.id, c])), [rows]);
}

export function useSubjects(classId: string | null | undefined): Subject[] | undefined {
  return useLiveQuery(async () => {
    if (!classId) return [];
    const rows = await getDb().subjects.where("classId").equals(classId).toArray();
    return rows.filter((s) => !s.deleted).sort((a, b) => a.order - b.order || compareText(a.name, b.name));
  }, [classId]);
}

export function sortStudents(list: Student[]): Student[] {
  return list.slice().sort((a, b) => (a.roll || 1e9) - (b.roll || 1e9) || compareText(a.name, b.name));
}

/** Active students of a class (optionally one section), sorted by roll. */
export function useClassStudents(classId: string | null | undefined, section?: string | null): Student[] | undefined {
  return useLiveQuery(async () => {
    if (!classId) return [];
    const rows = await getDb().students.where("classId").equals(classId).toArray();
    return sortStudents(rows.filter((s) => !s.deleted && s.status === "active" && (!section || s.section === section)));
  }, [classId, section]);
}

export function useSyncState(): SyncState {
  const [state, setState] = useState<SyncState>(() => getSyncEngine().state);
  useEffect(() => getSyncEngine().subscribe(setState), []);
  return state;
}

export function useOnline(): boolean {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return online;
}

/** Class options for <Select>. */
export function classOptions(classes: ClassRoom[] | undefined) {
  return (classes ?? []).map((c) => ({ value: c.id, label: c.name }));
}

export function sectionOptions(cls: ClassRoom | undefined) {
  return (cls?.sections ?? []).map((s) => ({ value: s, label: s }));
}
