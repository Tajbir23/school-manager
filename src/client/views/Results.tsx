"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { bnDigits } from "@/lib/bn";
import { GRADE_SCALE, type StudentResult } from "@/lib/grading";
import { buildExamResults } from "@/lib/results";
import type { Student, Subject } from "@/lib/types";
import { useApp } from "../context";
import { getDb } from "../db";
import { sectionOptions, sortStudents, useClassMap, useRecord, useSubjects } from "../hooks";
import { PrintButton, PrintHeader, SignatureLine } from "../print";
import { href, setQuery, useRoute } from "../router";
import { Empty, Field, Loading, PageHeader, Select, Tabs, cn } from "../ui";

interface Row {
  student: Student;
  result: StudentResult;
  position: number;
}

const fmtMarks = (m: number | null) => (m == null ? "অনু." : bnDigits(Number.isInteger(m) ? m : m.toFixed(1)));

export default function Results() {
  const { school, can } = useApp();
  const { query } = useRoute();
  const examId = query.get("exam") ?? "";
  const classId = query.get("class") ?? "";
  const section = query.get("section") ?? "";
  const view = (query.get("view") as "sheet" | "cards") || (query.get("student") ? "cards" : "sheet");
  const only = query.get("student") ?? "";
  const exam = useRecord("exams", examId);
  const classMap = useClassMap();
  const cls = classMap.get(classId);
  const subjects = useSubjects(classId);
  const data = useLiveQuery(async () => {
    const db = getDb();
    const marks = (await db.marks.where("examId").equals(examId).toArray()).filter((m) => !m.deleted && m.classId === classId);
    // Students now in the class, plus those who sat this exam in this class and were promoted since.
    const inClass = await db.students.where("classId").equals(classId).toArray();
    const known = new Set(inClass.map((s) => s.id));
    const moved = (await db.students.bulkGet(marks.map((m) => m.studentId).filter((id) => !known.has(id)))).filter((s): s is Student => !!s);
    return { marks, students: [...inClass, ...moved].filter((s) => !s.deleted) };
  }, [examId, classId]);

  // A class has at most a few hundred students: computing on each render is cheap.
  let inSection: Row[] | null = null;
  if (data && subjects && exam) {
    const out = buildExamResults({ examYear: exam.year, classId, students: data.students, marks: data.marks, subjects });
    const byId = new Map(out.map((o) => [o.student.id, o]));
    inSection = sortStudents(out.map((o) => o.student))
      .map((s) => byId.get(s.id)!)
      .filter((r) => !section || r.student.section === section);
  }
  const rows = inSection?.filter((r) => !only || r.student.id === only) ?? null;

  if (exam === undefined || (exam && cls && (!rows || !subjects))) return <Loading />;
  if (!exam || !cls || !rows || !subjects) return <Empty title="পরীক্ষা বা শ্রেণি পাওয়া যায়নি" />;

  const passed = rows.filter((r) => !r.result.failed).length;
  const gradeCount = new Map<string, number>();
  for (const r of rows) gradeCount.set(r.result.grade, (gradeCount.get(r.result.grade) ?? 0) + 1);

  return (
    <div>
      <PageHeader
        title={`ফলাফল — ${exam.name}`}
        subtitle={`${cls.name} · ${bnDigits(exam.year)}`}
        actions={
          <>
            {can("exams") && (
              <a href={href("/exams/marks", { exam: examId, class: classId, section })} className="btn btn-secondary no-underline">
                নম্বর এডিট
              </a>
            )}
            <PrintButton label={view === "sheet" ? "টেবুলেশন প্রিন্ট" : "মার্কশিট প্রিন্ট"} />
          </>
        }
      />
      <Tabs
        value={view}
        onChange={(v) => setQuery({ view: v })}
        items={[
          { value: "sheet", label: "টেবুলেশন শিট" },
          { value: "cards", label: "মার্কশিট" },
        ]}
      />
      <div className="no-print card mb-4 grid gap-3 p-3 sm:grid-cols-3">
        <Field label="শাখা">
          <Select value={section} onChange={(e) => setQuery({ section: e.target.value })} options={sectionOptions(cls)} placeholder="সব শাখা" />
        </Field>
        <Field label="শিক্ষার্থী">
          <Select
            value={only}
            onChange={(e) => setQuery({ student: e.target.value })}
            options={(inSection ?? []).map(({ student: s }) => ({ value: s.id, label: `${s.roll ? bnDigits(s.roll) + ". " : ""}${s.name}` }))}
            placeholder="সবাই"
          />
        </Field>
        <div className="flex flex-wrap items-end gap-2 pb-1 text-sm">
          <span className="chip">মোট {bnDigits(rows.length)}</span>
          <span className="chip text-brand-800">পাস {bnDigits(passed)}</span>
          <span className="chip text-accent-600">ফেল {bnDigits(rows.length - passed)}</span>
          {rows.length > 0 && <span className="chip">পাসের হার {bnDigits(Math.round((passed / rows.length) * 100))}%</span>}
        </div>
      </div>

      {rows.length === 0 ? (
        <Empty title="কোনো ফলাফল নেই" />
      ) : view === "sheet" ? (
        <div className="print-landscape">
          <PrintHeader school={school} compact title={`টেবুলেশন শিট — ${exam.name} ${bnDigits(exam.year)}`} subtitle={`${cls.name}${section ? ` (${section})` : ""} · পাস ${bnDigits(passed)}/${bnDigits(rows.length)}`} />
          <div className="card overflow-x-auto print-clean">
            <table className="tbl tbl-bordered text-xs">
              <thead>
                <tr>
                  <th>রোল</th>
                  <th>নাম</th>
                  {subjects.map((s) => (
                    <th key={s.id} className="text-center">
                      {s.name}
                      <div className="font-normal">({bnDigits(s.fullMarks)})</div>
                    </th>
                  ))}
                  <th className="text-center">মোট</th>
                  <th className="text-center">GPA</th>
                  <th className="text-center">গ্রেড</th>
                  <th className="text-center">মেধা</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.student.id}>
                    <td className="text-center">{r.student.roll ? bnDigits(r.student.roll) : "—"}</td>
                    <td className="whitespace-nowrap">
                      <a href={href("/exams/results", { exam: examId, class: classId, student: r.student.id, view: "cards" })} className="no-underline print:text-ink">
                        {r.student.name}
                      </a>
                    </td>
                    {r.result.subjects.map((sr) => (
                      <td key={sr.subjectId} className={cn("text-center", !sr.pass && "font-semibold text-accent-600")}>
                        {fmtMarks(sr.marks)}
                        <div className="text-[10px]">{sr.grade}</div>
                      </td>
                    ))}
                    <td className="text-center font-semibold">{bnDigits(r.result.total)}</td>
                    <td className="text-center font-semibold">{bnDigits(r.result.gpa.toFixed(2))}</td>
                    <td className={cn("text-center font-bold", r.result.failed ? "text-accent-600" : "text-brand-800")}>{r.result.grade}</td>
                    <td className="text-center">{r.result.failed ? "—" : bnDigits(r.position)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            {GRADE_SCALE.map((g) => (
              <span key={g.grade} className="chip">
                {g.grade}: {bnDigits(gradeCount.get(g.grade) ?? 0)} জন
              </span>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-6 print:space-y-0">
          {rows.map((r, i) => (
            <MarkSheet key={r.student.id} row={r} subjects={subjects} total={rows.length} last={i === rows.length - 1} examName={exam.name} year={exam.year} className={cls.name} />
          ))}
        </div>
      )}
    </div>
  );
}

function MarkSheet({ row, subjects, last, examName, year, className }: { row: Row; subjects: Subject[]; total: number; last: boolean; examName: string; year: number; className: string }) {
  const { school } = useApp();
  const { student: s, result: r } = row;
  return (
    <div className={cn("card mx-auto max-w-3xl bg-white p-6 print:max-w-none print:border-0 print:p-0 print:shadow-none", !last && "page-break")}>
      <PrintHeader school={school} title="একাডেমিক ট্রান্সক্রিপ্ট / মার্কশিট" subtitle={`${examName} — ${bnDigits(year)}`} />
      <div className="mb-4 flex gap-4">
        <table className="tbl tbl-bordered flex-1 text-sm">
          <tbody>
            <tr>
              <th className="w-36">শিক্ষার্থীর নাম</th>
              <td colSpan={3} className="font-semibold">
                {s.name}
              </td>
            </tr>
            <tr>
              <th>পিতার নাম</th>
              <td colSpan={3}>{s.fatherName || "—"}</td>
            </tr>
            <tr>
              <th>শ্রেণি</th>
              <td>
                {className}
                {s.section ? ` (${s.section})` : ""}
              </td>
              <th className="w-20">রোল</th>
              <td>{s.roll ? bnDigits(s.roll) : "—"}</td>
            </tr>
            <tr>
              <th>আইডি</th>
              <td>{s.studentId}</td>
              <th>মেধাস্থান</th>
              <td className="font-semibold">{r.failed ? "—" : bnDigits(row.position)}</td>
            </tr>
          </tbody>
        </table>
        <table className="tbl tbl-bordered hidden w-44 text-[11px] sm:table print:table">
          <thead>
            <tr>
              <th>নম্বর</th>
              <th>গ্রেড</th>
              <th>পয়েন্ট</th>
            </tr>
          </thead>
          <tbody>
            {[
              ["৮০-১০০", "A+", "৫.০০"],
              ["৭০-৭৯", "A", "৪.০০"],
              ["৬০-৬৯", "A-", "৩.৫০"],
              ["৫০-৫৯", "B", "৩.০০"],
              ["৪০-৪৯", "C", "২.০০"],
              ["৩৩-৩৯", "D", "১.০০"],
              ["০-৩২", "F", "০.০০"],
            ].map(([a, b, c]) => (
              <tr key={b}>
                <td className="!py-0.5">{a}</td>
                <td className="!py-0.5">{b}</td>
                <td className="!py-0.5">{c}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <table className="tbl tbl-bordered text-sm">
        <thead>
          <tr>
            <th className="w-10 text-center">ক্রম</th>
            <th>বিষয়</th>
            <th className="text-center">পূর্ণমান</th>
            <th className="text-center">প্রাপ্ত নম্বর</th>
            <th className="text-center">গ্রেড</th>
            <th className="text-center">গ্রেড পয়েন্ট</th>
          </tr>
        </thead>
        <tbody>
          {r.subjects.map((sr, i) => {
            const sub = subjects.find((x) => x.id === sr.subjectId);
            return (
              <tr key={sr.subjectId}>
                <td className="text-center">{bnDigits(i + 1)}</td>
                <td>
                  {sub?.name}
                  {sr.optional && <span className="text-xs text-muted"> (৪র্থ বিষয়)</span>}
                </td>
                <td className="text-center">{bnDigits(sr.fullMarks)}</td>
                <td className={cn("text-center", !sr.pass && "font-semibold text-accent-600")}>{fmtMarks(sr.marks)}</td>
                <td className="text-center font-semibold">{sr.grade}</td>
                <td className="text-center">{bnDigits(sr.point.toFixed(2))}</td>
              </tr>
            );
          })}
          <tr>
            <td colSpan={2} className="text-right font-semibold">
              সর্বমোট
            </td>
            <td className="text-center font-semibold">{bnDigits(r.fullTotal)}</td>
            <td className="text-center font-semibold">{bnDigits(r.total)}</td>
            <td className={cn("text-center text-base font-bold", r.failed ? "text-accent-600" : "text-brand-800")}>{r.grade}</td>
            <td className="text-center text-base font-bold">GPA {bnDigits(r.gpa.toFixed(2))}</td>
          </tr>
        </tbody>
      </table>
      <p className="mt-3 text-sm">
        ফলাফল: <b className={r.failed ? "text-accent-600" : "text-brand-800"}>{r.failed ? `অকৃতকার্য (${bnDigits(r.failedCount)} বিষয়ে)` : "কৃতকার্য"}</b>
      </p>
      <div className="grid grid-cols-3">
        <SignatureLine label="শ্রেণি শিক্ষক" />
        <SignatureLine label="অভিভাবক" />
        <SignatureLine label={school?.headTitle || "প্রধান শিক্ষক"} />
      </div>
    </div>
  );
}
