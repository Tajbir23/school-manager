"use client";

import { useMemo, useState } from "react";
import { BN_MONTHS, bnDigits, taka } from "@/lib/bn";
import { can } from "../auth";
import { useApp } from "../context";
import { useClasses, useTable } from "../hooks";
import { PrintButton, PrintHeader } from "../print";
import { href } from "../router";
import { Card, Loading, PageHeader, Select } from "../ui";

export default function Reports() {
  const { user, school } = useApp();
  const [year, setYear] = useState(school?.academicYear || new Date().getFullYear());
  const payments = useTable("payments");
  const transactions = useTable("transactions");
  const students = useTable("students");
  const classes = useClasses();
  const money = can(user.role, "fees");

  const monthly = useMemo(() => {
    if (!payments || !transactions) return null;
    const rows = BN_MONTHS.map((label, i) => {
      const ym = `${year}-${String(i + 1).padStart(2, "0")}`;
      const fee = payments.filter((p) => p.date.startsWith(ym)).reduce((a, p) => a + p.total, 0);
      const income = transactions.filter((t) => t.type === "income" && t.date.startsWith(ym)).reduce((a, t) => a + t.amount, 0);
      const expense = transactions.filter((t) => t.type === "expense" && t.date.startsWith(ym)).reduce((a, t) => a + t.amount, 0);
      return { label, fee, income, expense, net: fee + income - expense };
    });
    const total = rows.reduce((a, r) => ({ fee: a.fee + r.fee, income: a.income + r.income, expense: a.expense + r.expense, net: a.net + r.net }), { fee: 0, income: 0, expense: 0, net: 0 });
    return { rows, total };
  }, [payments, transactions, year]);

  const census = useMemo(() => {
    if (!students || !classes) return null;
    return classes.map((c) => {
      const list = students.filter((s) => s.classId === c.id && s.status === "active");
      return { c, total: list.length, boys: list.filter((s) => s.gender === "male").length, girls: list.filter((s) => s.gender === "female").length };
    });
  }, [students, classes]);

  if (!monthly || !census) return <Loading />;
  const maxVal = Math.max(1, ...monthly.rows.map((r) => Math.max(r.fee + r.income, r.expense)));

  const links = [
    { to: "/students", label: "শিক্ষার্থী তালিকা (শ্রেণিভিত্তিক)", show: true },
    { to: "/students/idcards", label: "আইডি কার্ড", show: true },
    { to: "/attendance?tab=report", label: "মাসিক হাজিরা শিট", show: can(user.role, "attendance") },
    { to: "/exams", label: "টেবুলেশন শিট ও মার্কশিট", show: can(user.role, "exams") },
    { to: "/fees?tab=payments", label: "দৈনিক/মাসিক আদায় রিপোর্ট", show: money },
    { to: "/fees?tab=dues", label: "বকেয়া তালিকা", show: money },
    { to: "/accounts", label: "মাসিক আয়-ব্যয় বিবরণী", show: can(user.role, "accounts") },
    { to: "/staff", label: "শিক্ষক-কর্মচারী তালিকা ও বেতন", show: can(user.role, "staff") },
  ].filter((l) => l.show);

  const totalStudents = census.reduce((a, r) => a + r.total, 0);

  return (
    <div>
      <PageHeader
        title="রিপোর্ট"
        actions={
          <>
            <Select className="!w-28" value={String(year)} onChange={(e) => setYear(Number(e.target.value))} options={[year - 2, year - 1, year, year + 1].map((y) => ({ value: String(y), label: bnDigits(y) }))} />
            <PrintButton />
          </>
        }
      />
      <div className="no-print mb-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {links.map((l) => (
          <a key={l.to} href={`#${l.to}`} className="card px-4 py-3 font-medium text-brand-800 no-underline hover:border-brand-400 hover:bg-brand-50">
            {l.label} →
          </a>
        ))}
      </div>
      <PrintHeader school={school} title={`বার্ষিক প্রতিবেদন — ${bnDigits(year)}`} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="শ্রেণিভিত্তিক শিক্ষার্থী সংখ্যা" bodyClassName="p-0" className="print-clean avoid-break">
          <table className="tbl">
            <thead>
              <tr>
                <th>শ্রেণি</th>
                <th className="text-right">ছাত্র</th>
                <th className="text-right">ছাত্রী</th>
                <th className="text-right">মোট</th>
              </tr>
            </thead>
            <tbody>
              {census.map((r) => (
                <tr key={r.c.id}>
                  <td>
                    <a href={href("/students", { class: r.c.id })}>{r.c.name}</a>
                  </td>
                  <td className="text-right">{bnDigits(r.boys)}</td>
                  <td className="text-right">{bnDigits(r.girls)}</td>
                  <td className="text-right font-medium">{bnDigits(r.total)}</td>
                </tr>
              ))}
              <tr>
                <td className="font-semibold">মোট</td>
                <td className="text-right font-semibold">{bnDigits(census.reduce((a, r) => a + r.boys, 0))}</td>
                <td className="text-right font-semibold">{bnDigits(census.reduce((a, r) => a + r.girls, 0))}</td>
                <td className="text-right font-bold">{bnDigits(totalStudents)}</td>
              </tr>
            </tbody>
          </table>
        </Card>
        {money && (
          <Card title={`মাসভিত্তিক আয়-ব্যয় (${bnDigits(year)})`} bodyClassName="p-0 overflow-x-auto" className="print-clean avoid-break">
            <table className="tbl">
              <thead>
                <tr>
                  <th>মাস</th>
                  <th className="text-right">ফি আদায়</th>
                  <th className="text-right">অন্যান্য আয়</th>
                  <th className="text-right">ব্যয়</th>
                  <th className="text-right">নিট</th>
                  <th className="no-print w-32"></th>
                </tr>
              </thead>
              <tbody>
                {monthly.rows.map((r) => (
                  <tr key={r.label}>
                    <td>{r.label}</td>
                    <td className="text-right">{taka(r.fee)}</td>
                    <td className="text-right">{taka(r.income)}</td>
                    <td className="text-right text-accent-600">{taka(r.expense)}</td>
                    <td className="text-right font-medium">{taka(r.net)}</td>
                    <td className="no-print">
                      <div className="h-1.5 rounded bg-brand-600" style={{ width: `${((r.fee + r.income) / maxVal) * 100}%` }} title="আয়" />
                      <div className="mt-0.5 h-1.5 rounded bg-accent-500" style={{ width: `${(r.expense / maxVal) * 100}%` }} title="ব্যয়" />
                    </td>
                  </tr>
                ))}
                <tr>
                  <td className="font-semibold">মোট</td>
                  <td className="text-right font-semibold">{taka(monthly.total.fee)}</td>
                  <td className="text-right font-semibold">{taka(monthly.total.income)}</td>
                  <td className="text-right font-semibold">{taka(monthly.total.expense)}</td>
                  <td className="text-right font-bold">{taka(monthly.total.net)}</td>
                  <td className="no-print"></td>
                </tr>
              </tbody>
            </table>
          </Card>
        )}
      </div>
    </div>
  );
}
