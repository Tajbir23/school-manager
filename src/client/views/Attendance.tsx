"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useState } from "react";
import { BN_WEEKDAYS, bnDateLong, bnDigits, bnMonth, daysInMonth, isISODate, thisMonth, todayISO } from "@/lib/bn";
import type { AttendanceMark } from "@/lib/types";
import { useApp } from "../context";
import { getDb } from "../db";
import { classOptions, sectionOptions, useClasses, useClassMap, useClassStudents } from "../hooks";
import { PrintButton, PrintHeader } from "../print";
import { save } from "../repo";
import { setQuery, useRoute } from "../router";
import { Button, Empty, Field, Input, Loading, PageHeader, Select, Tabs, cn, errorText, useUi } from "../ui";

export function attendanceId(date: string, classId: string, section: string) {
  return `att-${date}-${classId}-${section || "_"}`;
}

const MARK_STYLE: Record<AttendanceMark, string> = {
  P: "bg-brand-700 text-white border-brand-800",
  A: "bg-accent-500 text-white border-accent-600",
  L: "bg-gold-500 text-white border-[#8a6508]",
};
const MARK_LABEL: Record<AttendanceMark, string> = { P: "উপস্থিত", A: "অনুপস্থিত", L: "দেরি" };

export default function Attendance() {
  const { query } = useRoute();
  const classes = useClasses();
  const tab = (query.get("tab") as "take" | "report") || "take";
  const classId = query.get("class") || classes?.[0]?.id || "";
  const cls = classes?.find((c) => c.id === classId);
  const section = query.get("section") ?? cls?.sections[0] ?? "";

  if (!classes) return <Loading />;
  if (classes.length === 0) return <Empty title="আগে শ্রেণি যোগ করুন" />;

  return (
    <div>
      <PageHeader title="হাজিরা" subtitle="দৈনিক উপস্থিতি ও মাসিক রিপোর্ট" actions={tab === "report" ? <PrintButton /> : undefined} />
      <Tabs
        value={tab}
        onChange={(v) => setQuery({ tab: v === "take" ? "" : v })}
        items={[
          { value: "take", label: "হাজিরা নিন" },
          { value: "report", label: "মাসিক রিপোর্ট" },
        ]}
      />
      <div className="no-print card mb-4 grid gap-3 p-3 sm:grid-cols-3">
        <Field label="শ্রেণি">
          <Select value={classId} onChange={(e) => setQuery({ class: e.target.value, section: "" })} options={classOptions(classes)} />
        </Field>
        <Field label="শাখা">
          <Select value={section} onChange={(e) => setQuery({ section: e.target.value })} options={sectionOptions(cls)} />
        </Field>
        {tab === "take" ? <DateField /> : <MonthField />}
      </div>
      {tab === "take" ? <TakeAttendance classId={classId} section={section} /> : <MonthlyReport classId={classId} section={section} />}
    </div>
  );
}

function DateField() {
  const { query } = useRoute();
  const date = query.get("date") || todayISO();
  return (
    <Field label="তারিখ">
      <Input type="date" value={date} max={todayISO()} onChange={(e) => isISODate(e.target.value) && setQuery({ date: e.target.value === todayISO() ? "" : e.target.value })} />
    </Field>
  );
}

function MonthField() {
  const { query } = useRoute();
  const month = query.get("month") || thisMonth();
  return (
    <Field label="মাস">
      <Input type="month" value={month} onChange={(e) => e.target.value && setQuery({ month: e.target.value })} />
    </Field>
  );
}

function TakeAttendance({ classId, section }: { classId: string; section: string }) {
  const { query } = useRoute();
  const date = query.get("date") || todayISO();
  const students = useClassStudents(classId, section);
  const id = attendanceId(date, classId, section);
  const existing = useLiveQuery(async () => (await getDb().attendance.get(id)) ?? null, [id]);
  // Unsaved edits belong to one class/section/date; switching away discards them.
  const [draft, setDraft] = useState<{ id: string; marks: Record<string, AttendanceMark> } | null>(null);
  const [busy, setBusy] = useState(false);
  const { toast } = useUi();
  const dirty = draft?.id === id;
  const marks: Record<string, AttendanceMark> = draft && draft.id === id ? draft.marks : existing && !existing.deleted ? existing.marks : {};
  const setMarks = (next: Record<string, AttendanceMark>) => setDraft({ id, marks: next });

  if (!students || existing === undefined) return <Loading />;
  if (students.length === 0) return <Empty title="এই শ্রেণি/শাখায় কোনো সক্রিয় শিক্ষার্থী নেই" />;

  const saved = !!existing && !existing.deleted;
  const markOf = (sid: string): AttendanceMark => marks[sid] ?? "P";
  const counts = { P: 0, A: 0, L: 0 };
  for (const s of students) counts[markOf(s.id)]++;
  const weekday = new Date(`${date}T00:00:00`).getDay();

  function setAll(m: AttendanceMark) {
    setMarks(Object.fromEntries(students!.map((s) => [s.id, m])));
  }

  async function submit() {
    setBusy(true);
    try {
      const full: Record<string, AttendanceMark> = {};
      for (const s of students!) full[s.id] = markOf(s.id);
      await save("attendance", { id, date, classId, section, marks: full });
      setDraft(null);
      toast(`হাজিরা সংরক্ষণ হয়েছে — উপস্থিত ${bnDigits(counts.P + counts.L)}, অনুপস্থিত ${bnDigits(counts.A)}`);
    } catch (err) {
      toast(errorText(err), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm">
          <b>{bnDateLong(date)}</b> ({BN_WEEKDAYS[weekday]}) {weekday === 5 && <span className="badge ml-1 bg-gold-500/15 text-[#7a5a00]">সাপ্তাহিক ছুটির দিন</span>} ·{" "}
          {saved ? <span className="text-brand-700">সংরক্ষিত{dirty && " (পরিবর্তন অসংরক্ষিত)"}</span> : <span className="text-accent-600">এখনো নেওয়া হয়নি</span>}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => setAll("P")}>
            সবাই উপস্থিত
          </Button>
          <Button size="sm" onClick={() => setAll("A")}>
            সবাই অনুপস্থিত
          </Button>
        </div>
      </div>
      <div className="card divide-y divide-line">
        {students.map((s) => {
          const m = markOf(s.id);
          return (
            <div key={s.id} className="flex items-center gap-3 px-3 py-2">
              <span className="w-10 text-center font-semibold text-muted">{s.roll ? bnDigits(s.roll) : "—"}</span>
              <span className="min-w-0 flex-1 truncate font-medium">{s.name}</span>
              <div className="flex gap-1">
                {(["P", "A", "L"] as AttendanceMark[]).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setMarks({ ...marks, [s.id]: opt })}
                    className={cn("h-9 min-w-11 rounded border px-2 text-sm font-medium", m === opt ? MARK_STYLE[opt] : "border-line bg-white text-muted hover:bg-brand-50")}
                    aria-pressed={m === opt}
                    title={MARK_LABEL[opt]}
                  >
                    {opt === "P" ? "উ" : opt === "A" ? "অ" : "দে"}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <div className="sticky bottom-0 mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-line bg-paper/95 py-3 backdrop-blur">
        <p className="text-sm">
          উপস্থিত <b className="text-brand-700">{bnDigits(counts.P)}</b> · দেরি <b className="text-[#7a5a00]">{bnDigits(counts.L)}</b> · অনুপস্থিত <b className="text-accent-600">{bnDigits(counts.A)}</b>
        </p>
        <Button variant="primary" busy={busy} onClick={() => void submit()}>
          হাজিরা সংরক্ষণ করুন
        </Button>
      </div>
    </div>
  );
}

function MonthlyReport({ classId, section }: { classId: string; section: string }) {
  const { school } = useApp();
  const { query } = useRoute();
  const month = query.get("month") || thisMonth();
  const students = useClassStudents(classId, section);
  const classMap = useClassMap();
  const days = useLiveQuery(async () => {
    const rows = await getDb().attendance.where("classId").equals(classId).toArray();
    return rows.filter((a) => !a.deleted && a.section === section && a.date.startsWith(month));
  }, [classId, section, month]);

  const byDay = useMemo(() => new Map((days ?? []).map((d) => [Number(d.date.slice(8, 10)), d])), [days]);
  if (!students || !days) return <Loading />;
  const n = daysInMonth(month);
  const dayNums = Array.from({ length: n }, (_, i) => i + 1);
  const workDays = days.length;

  return (
    <div className="print-landscape">
      <PrintHeader school={school} compact title={`মাসিক হাজিরা — ${bnMonth(month)}`} subtitle={`${classMap.get(classId)?.name ?? ""}${section ? ` (${section})` : ""} · কার্যদিবস ${bnDigits(workDays)}`} />
      {students.length === 0 ? (
        <Empty title="কোনো শিক্ষার্থী নেই" />
      ) : (
        <div className="card overflow-x-auto print-clean">
          <table className="tbl tbl-bordered text-xs">
            <thead>
              <tr>
                <th className="!px-1.5">রোল</th>
                <th className="!px-1.5">নাম</th>
                {dayNums.map((d) => (
                  <th key={d} className={cn("!px-0.5 text-center", new Date(`${month}-${String(d).padStart(2, "0")}T00:00:00`).getDay() === 5 && "!bg-gold-500/15")}>
                    {bnDigits(d)}
                  </th>
                ))}
                <th className="!px-1 text-center">উ</th>
                <th className="!px-1 text-center">অ</th>
                <th className="!px-1 text-center">%</th>
              </tr>
            </thead>
            <tbody>
              {students.map((s) => {
                let p = 0,
                  a = 0;
                return (
                  <tr key={s.id}>
                    <td className="!px-1.5 text-center">{s.roll ? bnDigits(s.roll) : ""}</td>
                    <td className="!px-1.5 whitespace-nowrap">{s.name}</td>
                    {dayNums.map((d) => {
                      const m = byDay.get(d)?.marks[s.id];
                      if (m === "A") a++;
                      else if (m) p++;
                      return (
                        <td key={d} className={cn("!px-0.5 text-center font-semibold", m === "A" && "text-accent-600", m === "L" && "text-[#7a5a00]", m === "P" && "text-brand-700")}>
                          {m === "P" ? "✓" : m === "A" ? "✗" : m === "L" ? "দে" : ""}
                        </td>
                      );
                    })}
                    <td className="!px-1 text-center">{bnDigits(p)}</td>
                    <td className="!px-1 text-center">{bnDigits(a)}</td>
                    <td className="!px-1 text-center">{p + a ? bnDigits(Math.round((p / (p + a)) * 100)) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-2 text-xs text-muted">✓ উপস্থিত · ✗ অনুপস্থিত · দে = দেরিতে উপস্থিত (উপস্থিত হিসেবে গণ্য)</p>
    </div>
  );
}
