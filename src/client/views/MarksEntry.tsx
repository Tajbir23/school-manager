"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useMemo, useRef, useState } from "react";
import { bnDigits, parseNumber } from "@/lib/bn";
import { gradeFor } from "@/lib/grading";
import type { Marks } from "@/lib/types";
import { getDb } from "../db";
import { sectionOptions, useClassMap, useClassStudents, useRecord, useSubjects } from "../hooks";
import { saveMany, type Draft } from "../repo";
import { href, setQuery, useRoute } from "../router";
import { Button, Empty, Field, Loading, PageHeader, Select, cn, errorText, useUi } from "../ui";

export function marksId(examId: string, studentId: string) {
  return `marks-${examId}-${studentId}`;
}

type Draft2D = Record<string, Record<string, string>>;

export default function MarksEntry() {
  const { query } = useRoute();
  const examId = query.get("exam") ?? "";
  const classId = query.get("class") ?? "";
  const exam = useRecord("exams", examId);
  const classMap = useClassMap();
  const cls = classMap.get(classId);
  const section = query.get("section") ?? "";
  const subjectFilter = query.get("subject") ?? "";
  const students = useClassStudents(classId, section || null);
  const subjects = useSubjects(classId);
  const saved = useLiveQuery(async () => {
    const rows = await getDb().marks.where("examId").equals(examId).toArray();
    return new Map(rows.filter((r) => !r.deleted && r.classId === classId).map((r) => [r.studentId, r]));
  }, [examId, classId]);
  const [draft, setDraft] = useState<Draft2D>({});
  const [busy, setBusy] = useState(false);
  const { toast, confirm } = useUi();
  const gridRef = useRef<HTMLTableElement>(null);
  const changed = Object.keys(draft).length > 0;

  // Warn before leaving with unsaved marks.
  useEffect(() => {
    if (!changed) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [changed]);

  const shownSubjects = useMemo(() => (subjects ?? []).filter((s) => !subjectFilter || s.id === subjectFilter), [subjects, subjectFilter]);

  if (exam === undefined || !students || !subjects || !saved) return <Loading />;
  if (!exam || !cls) return <Empty title="পরীক্ষা বা শ্রেণি পাওয়া যায়নি" />;
  if (subjects.length === 0)
    return (
      <Empty title="এই শ্রেণিতে কোনো বিষয় নেই">
        <a href={href("/classes")}>শ্রেণি ও বিষয় পেজ থেকে বিষয় যোগ করুন</a>
      </Empty>
    );

  const valueOf = (studentId: string, subjectId: string): string => {
    const d = draft[studentId]?.[subjectId];
    if (d !== undefined) return d;
    const v = saved.get(studentId)?.marks[subjectId];
    return v == null ? "" : String(v);
  };

  function setValue(studentId: string, subjectId: string, v: string) {
    setDraft((prev) => ({ ...prev, [studentId]: { ...(prev[studentId] ?? {}), [subjectId]: v } }));
  }

  function errorOf(v: string, full: number): string | null {
    if (v.trim() === "") return null;
    const n = parseNumber(v);
    if (!Number.isFinite(n)) return "সংখ্যা দিন";
    if (n < 0 || n > full) return `০-${bnDigits(full)}`;
    return null;
  }

  async function submit() {
    const rows: Draft<"marks">[] = [];
    for (const [studentId, entries] of Object.entries(draft)) {
      const prev = saved!.get(studentId);
      const marks: Marks["marks"] = { ...(prev?.marks ?? {}) };
      for (const [subjectId, raw] of Object.entries(entries)) {
        const sub = subjects!.find((s) => s.id === subjectId);
        if (!sub) continue;
        const err = errorOf(raw, sub.fullMarks);
        if (err) {
          toast(`ভুল নম্বর: ${students!.find((s) => s.id === studentId)?.name ?? ""} — ${sub.name} (${err})`, "error");
          return;
        }
        marks[subjectId] = raw.trim() === "" ? null : parseNumber(raw);
      }
      rows.push({ id: marksId(examId, studentId), examId, studentId, classId, marks });
    }
    if (rows.length === 0) return;
    setBusy(true);
    try {
      await saveMany("marks", rows);
      setDraft({});
      toast(`${bnDigits(rows.length)} জনের নম্বর সংরক্ষণ হয়েছে`);
    } catch (err) {
      toast(errorText(err), "error");
    } finally {
      setBusy(false);
    }
  }

  async function changeFilter(patch: Record<string, string>) {
    if (changed && !(await confirm({ title: "অসংরক্ষিত নম্বর", message: "পরিবর্তনগুলো সংরক্ষণ না করে অন্য তালিকায় যাবেন?", confirmLabel: "হ্যাঁ, যাব" }))) return;
    setDraft({});
    setQuery(patch);
  }

  // Enter / arrow keys move between cells like a spreadsheet.
  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>, row: number, col: number) {
    const moves: Record<string, [number, number]> = { Enter: [1, 0], ArrowDown: [1, 0], ArrowUp: [-1, 0] };
    const mv = moves[e.key];
    if (!mv) return;
    e.preventDefault();
    const next = gridRef.current?.querySelector<HTMLInputElement>(`input[data-r="${row + mv[0]}"][data-c="${col + mv[1]}"]`);
    next?.focus();
    next?.select();
  }

  return (
    <div>
      <PageHeader
        title={`নম্বর প্রদান — ${exam.name}`}
        subtitle={`${cls.name} · ${bnDigits(exam.year)}`}
        actions={
          <>
            <a href={href("/exams/results", { exam: examId, class: classId, section })} className="btn btn-secondary no-underline">
              ফলাফল দেখুন
            </a>
            <Button variant="primary" busy={busy} disabled={!changed} onClick={() => void submit()}>
              সংরক্ষণ করুন
            </Button>
          </>
        }
      />
      <div className="card mb-4 grid gap-3 p-3 sm:grid-cols-3">
        <Field label="শাখা">
          <Select value={section} onChange={(e) => void changeFilter({ section: e.target.value })} options={sectionOptions(cls)} placeholder="সব শাখা" />
        </Field>
        <Field label="বিষয়" hint="মোবাইলে একটি করে বিষয় বেছে নিলে সুবিধা">
          <Select value={subjectFilter} onChange={(e) => void changeFilter({ subject: e.target.value })} options={subjects.map((s) => ({ value: s.id, label: s.name }))} placeholder="সব বিষয়" />
        </Field>
      </div>
      {students.length === 0 ? (
        <Empty title="কোনো সক্রিয় শিক্ষার্থী নেই" />
      ) : (
        <div className="card overflow-x-auto">
          <table ref={gridRef} className="tbl tbl-bordered">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 min-w-44">রোল · নাম</th>
                {shownSubjects.map((s) => (
                  <th key={s.id} className="min-w-24 text-center">
                    {s.name}
                    <div className="text-[11px] font-normal text-muted">পূর্ণমান {bnDigits(s.fullMarks)}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {students.map((st, r) => (
                <tr key={st.id}>
                  <td className="sticky left-0 z-[1] !bg-white font-medium whitespace-nowrap shadow-[1px_0_0_#cfcdc0]">
                    <span className="mr-1.5 inline-block min-w-6 text-muted">{st.roll ? bnDigits(st.roll) : "—"}</span>
                    {st.name}
                  </td>
                  {shownSubjects.map((sub, c) => {
                    const v = valueOf(st.id, sub.id);
                    const err = errorOf(v, sub.fullMarks);
                    const isDraft = draft[st.id]?.[sub.id] !== undefined;
                    const n = v.trim() === "" ? null : parseNumber(v);
                    const g = n != null && !err ? gradeFor(n, sub.fullMarks, sub.passMarks) : null;
                    return (
                      <td key={sub.id} className="!p-1">
                        <input
                          data-r={r}
                          data-c={c}
                          value={v}
                          inputMode="decimal"
                          onChange={(e) => setValue(st.id, sub.id, e.target.value)}
                          onKeyDown={(e) => onKeyDown(e, r, c)}
                          onFocus={(e) => e.target.select()}
                          className={cn("input !min-h-8 text-center", err && "!border-accent-500 !bg-accent-500/5", isDraft && !err && "!border-gold-500 !bg-[#fffbea]")}
                          aria-label={`${st.name} — ${sub.name}`}
                          title={err ?? (g ? `${g.grade} (${g.point})` : "খালি = অনুপস্থিত")}
                        />
                        {g && <div className={cn("text-center text-[10px]", g.pass ? "text-brand-700" : "text-accent-600")}>{g.grade}</div>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-2 text-xs text-muted">Enter চাপলে পরের শিক্ষার্থীর ঘরে যাবে। খালি ঘর = অনুপস্থিত/নম্বর দেওয়া হয়নি (ফলাফলে F)। হলুদ ঘর = অসংরক্ষিত পরিবর্তন।</p>
    </div>
  );
}
