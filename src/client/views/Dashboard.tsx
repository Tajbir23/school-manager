"use client";

import { useMemo } from "react";
import { bnDate, bnDateLong, bnDigits, bnNumber, taka, thisMonth, todayISO } from "@/lib/bn";
import { can } from "../auth";
import { useApp } from "../context";
import { useClassMap, useTable } from "../hooks";
import { href } from "../router";
import { Card, Empty, Loading, Stat } from "../ui";

export default function Dashboard() {
  const { user, school } = useApp();
  const students = useTable("students");
  const staff = useTable("staff");
  const attendance = useTable("attendance");
  const payments = useTable("payments");
  const transactions = useTable("transactions");
  const notices = useTable("notices");
  const classMap = useClassMap();

  const today = todayISO();
  const month = thisMonth();

  const stats = useMemo(() => {
    if (!students || !staff || !attendance || !payments || !transactions) return null;
    const active = students.filter((s) => s.status === "active");
    const boys = active.filter((s) => s.gender === "male").length;
    const girls = active.filter((s) => s.gender === "female").length;
    let present = 0;
    let marked = 0;
    for (const a of attendance) {
      if (a.date !== today) continue;
      for (const m of Object.values(a.marks)) {
        marked++;
        if (m === "P" || m === "L") present++;
      }
    }
    const todayCollection = payments.filter((p) => p.date === today).reduce((s, p) => s + p.total, 0);
    const monthCollection = payments.filter((p) => p.date.startsWith(month)).reduce((s, p) => s + p.total, 0);
    const monthIncome = transactions.filter((t) => t.type === "income" && t.date.startsWith(month)).reduce((s, t) => s + t.amount, 0);
    const monthExpense = transactions.filter((t) => t.type === "expense" && t.date.startsWith(month)).reduce((s, t) => s + t.amount, 0);
    const perClass = new Map<string, number>();
    for (const s of active) perClass.set(s.classId, (perClass.get(s.classId) ?? 0) + 1);
    return {
      total: active.length,
      boys,
      girls,
      teachers: staff.filter((s) => s.status === "active" && s.kind === "teacher").length,
      employees: staff.filter((s) => s.status === "active").length,
      present,
      marked,
      todayCollection,
      monthCollection,
      monthIncome: monthIncome + monthCollection,
      monthExpense,
      perClass,
    };
  }, [students, staff, attendance, payments, transactions, today, month]);

  if (!stats) return <Loading />;

  const recentPayments = (payments ?? []).slice().sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 6);
  const studentMap = new Map((students ?? []).map((s) => [s.id, s]));
  const recentNotices = (notices ?? []).slice().sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.date.localeCompare(a.date)).slice(0, 5);
  const classes = [...classMap.values()];

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-2 border-b border-line pb-3">
        <div>
          <h1 className="text-xl md:text-2xl">স্বাগতম, {user.name}</h1>
          <p className="text-sm text-muted">
            {bnDateLong(today)} · {school?.name}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="মোট শিক্ষার্থী" value={bnNumber(stats.total)} sub={`ছাত্র ${bnDigits(stats.boys)} · ছাত্রী ${bnDigits(stats.girls)}`} />
        <Stat
          label="আজকের উপস্থিতি"
          value={stats.marked ? `${bnDigits(Math.round((stats.present / stats.marked) * 100))}%` : "—"}
          sub={stats.marked ? `${bnDigits(stats.present)} / ${bnDigits(stats.marked)} জন` : "আজ হাজিরা নেওয়া হয়নি"}
          tone="gold"
        />
        {can(user.role, "fees") ? (
          <>
            <Stat label="আজকের আদায়" value={taka(stats.todayCollection)} tone="brand" />
            <Stat label="এ মাসের আদায়" value={taka(stats.monthCollection)} sub={`এ মাসে ব্যয় ${taka(stats.monthExpense)}`} tone="accent" />
          </>
        ) : (
          <>
            <Stat label="শিক্ষক" value={bnNumber(stats.teachers)} tone="brand" />
            <Stat label="মোট কর্মী" value={bnNumber(stats.employees)} tone="accent" />
          </>
        )}
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-3">
        <Card title="শ্রেণিভিত্তিক শিক্ষার্থী" className="lg:col-span-1" bodyClassName="p-0">
          {classes.length === 0 ? (
            <div className="p-4">
              <Empty title="কোনো শ্রেণি নেই" />
            </div>
          ) : (
            <table className="tbl">
              <tbody>
                {classes.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <a href={href("/students", { class: c.id })}>{c.name}</a>
                    </td>
                    <td className="text-right font-medium">{bnDigits(stats.perClass.get(c.id) ?? 0)} জন</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>

        {can(user.role, "fees") && (
          <Card title="সাম্প্রতিক আদায়" className="lg:col-span-1" bodyClassName="p-0" actions={<a href={href("/fees", { tab: "payments" })} className="text-sm">সব দেখুন</a>}>
            {recentPayments.length === 0 ? (
              <div className="p-4">
                <Empty title="এখনো কোনো আদায় নেই" />
              </div>
            ) : (
              <table className="tbl">
                <tbody>
                  {recentPayments.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <a href={href("/fees/receipt", { id: p.id })}>{studentMap.get(p.studentId)?.name ?? "—"}</a>
                        <div className="text-xs text-muted">{bnDate(p.date)}</div>
                      </td>
                      <td className="text-right font-medium">{taka(p.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        )}

        <Card title="নোটিশ বোর্ড" className="lg:col-span-1" actions={<a href={href("/notices")} className="text-sm">সব দেখুন</a>}>
          {recentNotices.length === 0 ? (
            <Empty title="কোনো নোটিশ নেই" />
          ) : (
            <ul className="space-y-3">
              {recentNotices.map((n) => (
                <li key={n.id} className="border-l-4 border-brand-300 pl-3">
                  <p className="font-medium">
                    {n.pinned && <span className="badge mr-1 bg-accent-500 text-white">জরুরি</span>}
                    {n.title}
                  </p>
                  <p className="text-xs text-muted">{bnDate(n.date)}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="no-print mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { to: "/attendance", label: "হাজিরা নিন", area: "attendance" as const },
          { to: "/fees", label: "বেতন আদায়", area: "fees" as const },
          { to: "/students/edit", label: "নতুন শিক্ষার্থী", area: "studentsEdit" as const },
          { to: "/exams", label: "পরীক্ষার নম্বর", area: "exams" as const },
        ]
          .filter((q) => can(user.role, q.area))
          .map((q) => (
            <a key={q.to} href={href(q.to)} className="card px-4 py-3 text-center font-medium text-brand-800 no-underline hover:border-brand-400 hover:bg-brand-50">
              {q.label}
            </a>
          ))}
      </div>
    </div>
  );
}
