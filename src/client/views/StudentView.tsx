"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useMemo } from "react";
import { ageOn, bnDate, bnDigits, bnMonth, taka, thisMonth } from "@/lib/bn";
import { dueMonths } from "@/lib/fees";
import { computeResult } from "@/lib/grading";
import { can } from "../auth";
import { useApp } from "../context";
import { getDb } from "../db";
import { useClassMap, useRecord, useSubjects, useTable } from "../hooks";
import { PrintButton, PrintHeader } from "../print";
import { href, useRoute } from "../router";
import { Card, Empty, Loading, PageHeader } from "../ui";
import { Avatar } from "./Students";

export default function StudentView() {
  const { user, school } = useApp();
  const { query } = useRoute();
  const id = query.get("id");
  const s = useRecord("students", id);
  const classMap = useClassMap();
  const heads = useTable("feeHeads");
  const exams = useTable("exams");
  const subjects = useSubjects(s?.classId);
  const payments = useLiveQuery(async () => (id ? (await getDb().payments.where("studentId").equals(id).toArray()).filter((p) => !p.deleted) : []), [id]);
  const marks = useLiveQuery(async () => (id ? (await getDb().marks.where("studentId").equals(id).toArray()).filter((m) => !m.deleted) : []), [id]);
  const attendance = useLiveQuery(async () => (s ? (await getDb().attendance.where("classId").equals(s.classId).toArray()).filter((a) => !a.deleted) : []), [s?.classId]);

  const year = school?.academicYear || new Date().getFullYear();
  const dues = useMemo(() => (s && heads && payments ? dueMonths(s, heads, payments, year) : []), [s, heads, payments, year]);

  const att = useMemo(() => {
    if (!s || !attendance) return null;
    const month = thisMonth();
    let p = 0,
      a = 0,
      l = 0,
      mp = 0,
      mt = 0;
    for (const day of attendance) {
      if (!day.date.startsWith(String(year))) continue;
      const m = day.marks[s.id];
      if (!m) continue;
      if (m === "P") p++;
      else if (m === "A") a++;
      else l++;
      if (day.date.startsWith(month)) {
        mt++;
        if (m !== "A") mp++;
      }
    }
    return { p, a, l, total: p + a + l, mp, mt };
  }, [s, attendance, year]);

  if (s === undefined || !payments || !marks) return <Loading />;
  if (!s) return <Empty title="শিক্ষার্থী পাওয়া যায়নি" />;
  const cls = classMap.get(s.classId);
  const age = s.dob ? ageOn(s.dob) : null;
  const dueTotal = dues.reduce((sum, d) => sum + d.amount, 0);
  const examRows = (exams ?? []).filter((e) => marks.some((m) => m.examId === e.id)).sort((a, b) => b.year - a.year || b.startDate.localeCompare(a.startDate));

  const info: [string, string][] = [
    ["শিক্ষার্থী আইডি", s.studentId],
    ["শ্রেণি", `${cls?.name ?? "—"}${s.section ? ` (${s.section})` : ""}`],
    ["রোল", s.roll ? bnDigits(s.roll) : "—"],
    ["সেশন", s.session ? bnDigits(s.session) : "—"],
    ["পিতার নাম", s.fatherName],
    ["মাতার নাম", s.motherName],
    ["অভিভাবকের মোবাইল", s.guardianPhone],
    ["জন্ম তারিখ", s.dob ? `${bnDate(s.dob)}${age !== null ? ` (${bnDigits(age)} বছর)` : ""}` : ""],
    ["লিঙ্গ", s.gender === "male" ? "ছেলে" : s.gender === "female" ? "মেয়ে" : "অন্যান্য"],
    ["ধর্ম", s.religion],
    ["রক্তের গ্রুপ", s.bloodGroup],
    ["জন্ম নিবন্ধন", s.birthRegNo],
    ["ভর্তির তারিখ", bnDate(s.admissionDate)],
    ["বেতন ছাড়", s.feeDiscountPct ? `${bnDigits(s.feeDiscountPct)}%` : "নেই"],
    ["ঠিকানা", s.address],
  ];

  return (
    <div>
      <PageHeader
        title={s.name}
        subtitle={`${cls?.name ?? ""} · রোল ${s.roll ? bnDigits(s.roll) : "—"}`}
        actions={
          <>
            {can(user.role, "fees") && (
              <a href={href("/fees", { student: s.id })} className="btn btn-primary no-underline">
                বেতন আদায়
              </a>
            )}
            {can(user.role, "studentsEdit") && (
              <a href={href("/students/edit", { id: s.id })} className="btn btn-secondary no-underline">
                এডিট
              </a>
            )}
            <PrintButton />
          </>
        }
      />
      <PrintHeader school={school} title="শিক্ষার্থীর প্রোফাইল" />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="প্রোফাইল" className="lg:col-span-2 print-clean">
          <div className="flex flex-col gap-4 sm:flex-row">
            <div className="shrink-0">
              <Avatar s={s} size="h-32 w-32" />
            </div>
            <table className="tbl tbl-bordered">
              <tbody>
                <tr>
                  <th className="w-44">নাম</th>
                  <td>
                    {s.name}
                    {s.nameEn && <span className="text-muted"> ({s.nameEn})</span>}
                    {s.status !== "active" && <span className="badge ml-2 bg-[#eee] text-muted">নিষ্ক্রিয়</span>}
                  </td>
                </tr>
                {info.map(([k, v]) => (
                  <tr key={k}>
                    <th>{k}</th>
                    <td>{v || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {s.notes && <p className="mt-3 text-sm">মন্তব্য: {s.notes}</p>}
        </Card>

        <div className="no-print space-y-4">
          {att && (
            <Card title={`উপস্থিতি (${bnDigits(year)})`}>
              <div className="grid grid-cols-3 gap-2 text-center text-sm">
                <div className="rounded bg-brand-50 p-2">
                  <p className="text-lg font-semibold text-brand-800">{bnDigits(att.p)}</p>উপস্থিত
                </div>
                <div className="rounded bg-accent-500/10 p-2">
                  <p className="text-lg font-semibold text-accent-600">{bnDigits(att.a)}</p>অনুপস্থিত
                </div>
                <div className="rounded bg-[#fff8e1] p-2">
                  <p className="text-lg font-semibold text-[#7a5a00]">{bnDigits(att.l)}</p>দেরি
                </div>
              </div>
              <p className="mt-2 text-sm text-muted">
                মোট {bnDigits(att.total)} দিন · উপস্থিতির হার {att.total ? bnDigits(Math.round(((att.p + att.l) / att.total) * 100)) : "০"}% · এ মাসে {bnDigits(att.mp)}/{bnDigits(att.mt)}
              </p>
            </Card>
          )}
          {can(user.role, "fees") && (
            <Card title={`বকেয়া (${bnDigits(year)})`}>
              {dues.length === 0 ? (
                <p className="text-sm text-brand-800">কোনো বকেয়া নেই ✓</p>
              ) : (
                <>
                  <p className="text-lg font-semibold text-accent-600">{taka(dueTotal)}</p>
                  <ul className="mt-1 text-sm text-muted">
                    {dues.slice(0, 12).map((d) => (
                      <li key={`${d.headId}-${d.month}`}>
                        {d.headName} — {bnMonth(d.month)} ({taka(d.amount)})
                      </li>
                    ))}
                    {dues.length > 12 && <li>আরও {bnDigits(dues.length - 12)}টি…</li>}
                  </ul>
                </>
              )}
            </Card>
          )}
        </div>

        {can(user.role, "fees") && (
          <Card title="পেমেন্ট ইতিহাস" className="no-print lg:col-span-2" bodyClassName="p-0 overflow-x-auto">
            {payments.length === 0 ? (
              <div className="p-4">
                <Empty title="কোনো পেমেন্ট নেই" />
              </div>
            ) : (
              <table className="tbl">
                <thead>
                  <tr>
                    <th>তারিখ</th>
                    <th>রসিদ নং</th>
                    <th>বিবরণ</th>
                    <th className="text-right">টাকা</th>
                  </tr>
                </thead>
                <tbody>
                  {payments
                    .slice()
                    .sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt - a.updatedAt)
                    .map((p) => (
                      <tr key={p.id}>
                        <td>{bnDate(p.date)}</td>
                        <td>
                          <a href={href("/fees/receipt", { id: p.id })}>{p.receiptNo}</a>
                        </td>
                        <td className="text-sm">{p.items.map((i) => (i.month ? `${i.headName} (${bnMonth(i.month)})` : i.headName)).join(", ")}</td>
                        <td className="text-right font-medium">{taka(p.total)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            )}
          </Card>
        )}

        <Card title="পরীক্ষার ফলাফল" className="no-print" bodyClassName="p-0">
          {examRows.length === 0 || !subjects ? (
            <div className="p-4">
              <Empty title="কোনো ফলাফল নেই" />
            </div>
          ) : (
            <table className="tbl">
              <tbody>
                {examRows.map((e) => {
                  const m = marks.find((x) => x.examId === e.id);
                  const r = computeResult(subjects, m?.marks ?? {});
                  return (
                    <tr key={e.id}>
                      <td>
                        <a href={href("/exams/results", { exam: e.id, class: s.classId, student: s.id })}>{e.name}</a>
                        <div className="text-xs text-muted">{bnDigits(e.year)}</div>
                      </td>
                      <td className="text-right">
                        <span className={r.failed ? "font-semibold text-accent-600" : "font-semibold text-brand-800"}>{r.grade}</span>
                        <div className="text-xs text-muted">GPA {bnDigits(r.gpa.toFixed(2))}</div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </Card>
      </div>
    </div>
  );
}
