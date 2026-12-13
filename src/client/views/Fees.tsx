"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useState } from "react";
import { BN_MONTHS, bnDate, bnDigits, bnMonth, compareText, parseNumber, taka, thisMonth, todayISO } from "@/lib/bn";
import { dueMonths, headAmount, monthlyAmountFor, newReceiptNo, paidMonthKeys } from "@/lib/fees";
import type { FeeHead, Payment, PayMethod, PaymentItem, Student } from "@/lib/types";
import { useApp } from "../context";
import { getDb } from "../db";
import { classOptions, sortStudents, useClasses, useClassMap, useRecord, useTable } from "../hooks";
import { Icon } from "../icons";
import { PrintButton, PrintHeader } from "../print";
import { saveTextFile, toCsv } from "../platform";
import { remove, save } from "../repo";
import { href, navigate, setQuery, useRoute } from "../router";
import { Button, Card, Checkbox, Empty, Field, Input, Loading, Modal, PageHeader, Select, Tabs, cn, errorText, useUi } from "../ui";
import { METHOD_OPTIONS } from "./Staff";
import { Avatar } from "./Students";

type Tab = "collect" | "payments" | "dues" | "heads";

export default function Fees() {
  const { query } = useRoute();
  const { can } = useApp();
  const items = [
    { value: "collect" as const, label: "আদায় করুন", show: can("fees") },
    { value: "payments" as const, label: "আদায়ের তালিকা", show: can("fees") },
    { value: "dues" as const, label: "বকেয়া তালিকা", show: can("fees") },
    { value: "heads" as const, label: "ফি নির্ধারণ", show: can("feesManage") },
  ].filter((i) => i.show);
  const first = items[0]?.value ?? "collect";
  const asked = query.get("tab") as Tab | null;
  const tab: Tab = asked && items.some((i) => i.value === asked) ? asked : first;
  return (
    <div>
      <PageHeader title="বেতন ও ফি" subtitle="আদায়, রসিদ, বকেয়া তালিকা ও ফি নির্ধারণ" actions={tab === "payments" || tab === "dues" ? <PrintButton /> : undefined} />
      <Tabs
        value={tab}
        onChange={(v) => navigate("/fees", v === first ? {} : { tab: v }, true)}
        items={items}
      />
      {tab === "collect" && <Collect />}
      {tab === "payments" && <Payments />}
      {tab === "dues" && <Dues />}
      {tab === "heads" && <Heads />}
    </div>
  );
}

/* ------------------------------ Collect ------------------------------ */

function StudentPicker({ onPick }: { onPick: (id: string) => void }) {
  const students = useTable("students");
  const classes = useClasses();
  const classMap = useClassMap();
  const [classId, setClassId] = useState("");
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    const rows = (students ?? []).filter(
      (x) => x.status === "active" && (!classId || x.classId === classId) && (!s || [x.name, x.nameEn, x.studentId, String(x.roll), bnDigits(x.roll || 0), x.guardianPhone].some((v) => (v ?? "").toLowerCase().includes(s))),
    );
    return sortStudents(rows).slice(0, 60);
  }, [students, classId, q]);

  return (
    <Card title="শিক্ষার্থী নির্বাচন করুন">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="শ্রেণি">
          <Select value={classId} onChange={(e) => setClassId(e.target.value)} options={classOptions(classes)} placeholder="সব শ্রেণি" />
        </Field>
        <Field label="নাম / আইডি / রোল / ফোন">
          <Input value={q} onChange={(e) => setQ(e.target.value)} autoFocus placeholder="খুঁজুন…" />
        </Field>
      </div>
      <div className="mt-3 max-h-[50vh] divide-y divide-line overflow-y-auto rounded border border-line">
        {!students ? (
          <Loading />
        ) : list.length === 0 ? (
          <p className="p-3 text-sm text-muted">কাউকে পাওয়া যায়নি</p>
        ) : (
          list.map((s) => (
            <button key={s.id} type="button" onClick={() => onPick(s.id)} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-brand-50">
              <Avatar s={s} size="h-8 w-8" />
              <span className="min-w-0 flex-1">
                <span className="font-medium">{s.name}</span>
                <span className="block text-xs text-muted">
                  {classMap.get(s.classId)?.name} {s.section && `(${s.section})`} · রোল {s.roll ? bnDigits(s.roll) : "—"} · আইডি {s.studentId}
                </span>
              </span>
            </button>
          ))
        )}
      </div>
    </Card>
  );
}

function Collect() {
  const { query } = useRoute();
  const studentId = query.get("student");
  if (!studentId) return <StudentPicker onPick={(id) => setQuery({ student: id })} />;
  return <CollectFor key={studentId} studentId={studentId} />;
}

function CollectFor({ studentId }: { studentId: string }) {
  const { user, school } = useApp();
  const { toast } = useUi();
  const student = useRecord("students", studentId);
  const heads = useTable("feeHeads");
  const classMap = useClassMap();
  const payments = useLiveQuery(async () => (await getDb().payments.where("studentId").equals(studentId).toArray()).filter((p) => !p.deleted), [studentId]);
  const [year, setYear] = useState(school?.academicYear || new Date().getFullYear());
  const [months, setMonths] = useState<Set<string>>(new Set());
  const [oneTime, setOneTime] = useState<Record<string, string>>({});
  const [discount, setDiscount] = useState("");
  const [method, setMethod] = useState<PayMethod>("cash");
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const sortedHeads = useMemo(() => (heads ?? []).slice().sort((a, b) => a.order - b.order || compareText(a.name, b.name)), [heads]);
  const paid = useMemo(() => paidMonthKeys(payments ?? []), [payments]);
  const dues = useMemo(() => (student && heads && payments ? dueMonths(student, heads, payments, year) : []), [student, heads, payments, year]);

  if (student === undefined || !heads || !payments) return <Loading />;
  if (!student) return <Empty title="শিক্ষার্থী পাওয়া যায়নি" />;
  const s: Student = student;
  const monthlyHeads = sortedHeads.filter((h) => h.monthly);
  const otherHeads = sortedHeads.filter((h) => !h.monthly);

  const items: PaymentItem[] = [];
  for (const h of monthlyHeads) {
    const amount = monthlyAmountFor(h, s);
    for (let m = 1; m <= 12; m++) {
      const ym = `${year}-${String(m).padStart(2, "0")}`;
      if (months.has(`${h.id}|${ym}`)) items.push({ headId: h.id, headName: h.name, month: ym, amount });
    }
  }
  for (const h of otherHeads) {
    if (oneTime[h.id] === undefined) continue;
    const amount = parseNumber(oneTime[h.id]);
    items.push({ headId: h.id, headName: h.name, month: null, amount: Number.isFinite(amount) ? amount : NaN });
  }
  const subtotal = items.reduce((sum, i) => sum + (Number.isFinite(i.amount) ? i.amount : 0), 0);
  const disc = discount.trim() ? parseNumber(discount) : 0;
  const total = Math.max(0, subtotal - (Number.isFinite(disc) ? disc : 0));

  function toggleMonth(key: string) {
    setMonths((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  async function submit() {
    if (items.length === 0) return toast("অন্তত একটি ফি নির্বাচন করুন", "error");
    if (items.some((i) => !(i.amount >= 0))) return toast("ফি এর পরিমাণ সঠিকভাবে লিখুন", "error");
    if (!(disc >= 0) || disc > subtotal) return toast("ছাড়ের পরিমাণ সঠিক নয়", "error");
    setBusy(true);
    try {
      const id = await save("payments", {
        receiptNo: newReceiptNo(new Date(`${date}T12:00:00`)),
        studentId: s.id,
        classId: s.classId,
        date,
        items,
        subtotal,
        discount: disc || 0,
        total,
        method,
        note: note.trim(),
        collectedBy: user.name,
      });
      toast("আদায় সংরক্ষণ হয়েছে");
      navigate("/fees/receipt", { id, new: 1 });
    } catch (err) {
      toast(errorText(err), "error");
      setBusy(false);
    }
  }

  const dueTotal = dues.reduce((a, d) => a + d.amount, 0);
  const current = thisMonth();
  const yearOptions = [...new Set([year - 1, year, year + 1, new Date().getFullYear()])].sort().map((y) => ({ value: String(y), label: bnDigits(y) }));

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
      <div className="space-y-4">
        <Card
          title="শিক্ষার্থী"
          actions={
            <Button size="sm" onClick={() => setQuery({ student: "" })}>
              পরিবর্তন
            </Button>
          }
        >
          <div className="flex flex-wrap items-center gap-3">
            <Avatar s={s} size="h-14 w-14" />
            <div className="min-w-0 flex-1">
              <a href={href("/students/view", { id: s.id })} className="text-lg font-semibold">
                {s.name}
              </a>
              <p className="text-sm text-muted">
                {classMap.get(s.classId)?.name} {s.section && `(${s.section})`} · রোল {s.roll ? bnDigits(s.roll) : "—"} · আইডি {s.studentId}
                {s.feeDiscountPct ? ` · বেতন ছাড় ${bnDigits(s.feeDiscountPct)}%` : ""}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-muted">{bnDigits(year)} সালের বকেয়া</p>
              <p className={cn("text-lg font-semibold", dueTotal ? "text-accent-600" : "text-brand-700")}>{taka(dueTotal)}</p>
            </div>
          </div>
        </Card>

        <Card
          title="মাসিক ফি"
          actions={
            <>
              <Select
                className="!w-28"
                value={String(year)}
                onChange={(e) => {
                  setYear(Number(e.target.value));
                  setMonths(new Set());
                }}
                options={yearOptions}
              />
              {dues.length > 0 && (
                <Button size="sm" onClick={() => setMonths(new Set(dues.map((d) => `${d.headId}|${d.month}`)))}>
                  সব বকেয়া নির্বাচন
                </Button>
              )}
            </>
          }
        >
          {monthlyHeads.length === 0 ? (
            <p className="text-sm text-muted">কোনো মাসিক ফি নির্ধারণ করা নেই (ফি নির্ধারণ ট্যাব দেখুন)</p>
          ) : (
            monthlyHeads.map((h) => {
              const amount = monthlyAmountFor(h, s);
              return (
                <div key={h.id} className="mb-3 last:mb-0">
                  <p className="mb-1.5 text-sm font-medium">
                    {h.name} — প্রতি মাসে {taka(amount)}
                  </p>
                  <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                    {BN_MONTHS.map((label, i) => {
                      const ym = `${year}-${String(i + 1).padStart(2, "0")}`;
                      const key = `${h.id}|${ym}`;
                      const isPaid = paid.has(key);
                      const isDue = dues.some((d) => d.headId === h.id && d.month === ym);
                      const sel = months.has(key);
                      return (
                        <button
                          key={ym}
                          type="button"
                          disabled={isPaid || amount <= 0}
                          onClick={() => toggleMonth(key)}
                          className={cn(
                            "rounded border px-1 py-1.5 text-xs font-medium",
                            isPaid && "cursor-not-allowed border-brand-200 bg-brand-50 text-brand-700",
                            !isPaid && sel && "border-brand-800 bg-brand-700 text-white",
                            !isPaid && !sel && isDue && "border-accent-500/50 bg-accent-500/5 text-accent-600 hover:bg-accent-500/10",
                            !isPaid && !sel && !isDue && "border-line bg-white text-muted hover:bg-brand-50",
                          )}
                          title={isPaid ? "পরিশোধিত" : isDue ? "বকেয়া" : ym > current ? "অগ্রিম" : ""}
                        >
                          {isPaid ? "✓ " : ""}
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
          <p className="mt-2 text-xs text-muted">সবুজ ✓ = পরিশোধিত · লাল = বকেয়া · ধূসর = অগ্রিম/প্রযোজ্য নয়</p>
        </Card>

        {otherHeads.length > 0 && (
          <Card title="অন্যান্য ফি">
            <div className="space-y-2">
              {otherHeads.map((h) => {
                const on = oneTime[h.id] !== undefined;
                return (
                  <div key={h.id} className="flex flex-wrap items-center gap-3">
                    <div className="min-w-48 flex-1">
                      <Checkbox
                        label={h.name}
                        checked={on}
                        onChange={(v) =>
                          setOneTime((prev) => {
                            const next = { ...prev };
                            if (v) next[h.id] = String(headAmount(h, s.classId));
                            else delete next[h.id];
                            return next;
                          })
                        }
                      />
                    </div>
                    <Input className="!w-36" disabled={!on} value={oneTime[h.id] ?? ""} onChange={(e) => setOneTime({ ...oneTime, [h.id]: e.target.value })} inputMode="decimal" placeholder={String(headAmount(h, s.classId))} />
                  </div>
                );
              })}
            </div>
          </Card>
        )}
      </div>

      <div>
        <div className="card p-4 lg:sticky lg:top-16">
          <h2 className="card-title mb-3">পেমেন্ট</h2>
          {items.length === 0 ? (
            <p className="text-sm text-muted">মাস বা ফি নির্বাচন করুন</p>
          ) : (
            <ul className="mb-3 max-h-56 space-y-1 overflow-y-auto text-sm">
              {items.map((i) => (
                <li key={`${i.headId}-${i.month}`} className="flex justify-between gap-2">
                  <span>
                    {i.headName}
                    {i.month && <span className="text-muted"> ({bnMonth(i.month)})</span>}
                  </span>
                  <span>{Number.isFinite(i.amount) ? taka(i.amount) : "?"}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="space-y-3 border-t border-line pt-3">
            <div className="flex justify-between text-sm">
              <span>উপমোট</span>
              <span>{taka(subtotal)}</span>
            </div>
            <Field label="ছাড় (টাকা)">
              <Input value={discount} onChange={(e) => setDiscount(e.target.value)} inputMode="decimal" placeholder="০" />
            </Field>
            <div className="flex justify-between border-t border-line pt-2 text-lg font-semibold text-brand-900">
              <span>মোট</span>
              <span>{taka(total)}</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Field label="মাধ্যম">
                <Select value={method} onChange={(e) => setMethod(e.target.value as PayMethod)} options={METHOD_OPTIONS} />
              </Field>
              <Field label="তারিখ">
                <Input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
              </Field>
            </div>
            <Field label="মন্তব্য">
              <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="ট্রানজেকশন আইডি ইত্যাদি" />
            </Field>
            <Button variant="primary" className="w-full" busy={busy} disabled={items.length === 0} onClick={() => void submit()}>
              আদায় করুন ও রসিদ দিন
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------ Payments ------------------------------ */

function Payments() {
  const { school, can } = useApp();
  const { query } = useRoute();
  const { toast, confirm } = useUi();
  const from = query.get("from") || todayISO();
  const to = query.get("to") || from;
  const classId = query.get("class") || "";
  const classes = useClasses();
  const classMap = useClassMap();
  const students = useTable("students");
  const payments = useLiveQuery(async () => {
    const rows = await getDb().payments.where("date").between(from, to, true, true).toArray();
    return rows.filter((p) => !p.deleted && (!classId || p.classId === classId)).sort((a, b) => a.date.localeCompare(b.date) || a.updatedAt - b.updatedAt);
  }, [from, to, classId]);
  const studentMap = useMemo(() => new Map((students ?? []).map((s) => [s.id, s])), [students]);

  if (!payments || !classes) return <Loading />;
  const list: Payment[] = payments;
  const total = list.reduce((a, p) => a + p.total, 0);
  const byMethod = new Map<string, number>();
  for (const p of list) byMethod.set(p.method, (byMethod.get(p.method) ?? 0) + p.total);

  async function del(id: string, receiptNo: string) {
    if (!(await confirm({ title: "রসিদ বাতিল করবেন?", message: `রসিদ ${receiptNo} মুছে যাবে এবং মাসগুলো আবার বকেয়া দেখাবে।`, danger: true, confirmLabel: "বাতিল করুন" }))) return;
    await remove("payments", id);
    toast("রসিদ বাতিল হয়েছে");
  }

  async function exportCsv() {
    const rows: (string | number)[][] = [["তারিখ", "রসিদ নং", "শিক্ষার্থী", "আইডি", "শ্রেণি", "বিবরণ", "মাধ্যম", "টাকা"]];
    for (const p of list) {
      const s = studentMap.get(p.studentId);
      rows.push([p.date, p.receiptNo, s?.name ?? "", s?.studentId ?? "", classMap.get(p.classId)?.name ?? "", p.items.map((i) => (i.month ? `${i.headName} ${i.month}` : i.headName)).join("; "), p.method, p.total]);
    }
    await saveTextFile(`collections-${from}-${to}.csv`, toCsv(rows), "text/csv").catch((err: unknown) => toast(errorText(err), "error"));
  }

  return (
    <div>
      <div className="no-print card mb-4 grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="শুরুর তারিখ">
          <Input type="date" value={from} onChange={(e) => e.target.value && setQuery({ from: e.target.value, to: e.target.value > to ? e.target.value : to })} />
        </Field>
        <Field label="শেষ তারিখ">
          <Input type="date" value={to} onChange={(e) => e.target.value && setQuery({ to: e.target.value < from ? from : e.target.value })} />
        </Field>
        <Field label="শ্রেণি">
          <Select value={classId} onChange={(e) => setQuery({ class: e.target.value })} options={classOptions(classes)} placeholder="সব শ্রেণি" />
        </Field>
        <div className="flex items-end gap-2">
          <Button onClick={() => setQuery({ from: `${thisMonth()}-01`, to: todayISO() })}>এ মাস</Button>
          <Button onClick={() => void exportCsv()}>CSV</Button>
        </div>
      </div>
      <PrintHeader school={school} title="আদায় রিপোর্ট" subtitle={`${bnDate(from)} থেকে ${bnDate(to)}${classId ? ` · ${classMap.get(classId)?.name ?? ""}` : ""}`} />
      <div className="mb-3 flex flex-wrap gap-2 text-sm">
        <span className="chip font-semibold">মোট আদায়: {taka(total)}</span>
        <span className="chip">রসিদ: {bnDigits(list.length)}টি</span>
        {[...byMethod].map(([m, v]) => (
          <span key={m} className="chip">
            {METHOD_OPTIONS.find((o) => o.value === m)?.label}: {taka(v)}
          </span>
        ))}
      </div>
      {list.length === 0 ? (
        <Empty title="এই সময়ে কোনো আদায় নেই" />
      ) : (
        <div className="card overflow-x-auto print-clean">
          <table className="tbl">
            <thead>
              <tr>
                <th>তারিখ</th>
                <th>রসিদ</th>
                <th>শিক্ষার্থী</th>
                <th>বিবরণ</th>
                <th className="text-right">টাকা</th>
                <th className="no-print"></th>
              </tr>
            </thead>
            <tbody>
              {list.map((p) => {
                const s = studentMap.get(p.studentId);
                return (
                  <tr key={p.id}>
                    <td className="whitespace-nowrap">{bnDate(p.date)}</td>
                    <td className="whitespace-nowrap">
                      <a href={href("/fees/receipt", { id: p.id })}>{p.receiptNo}</a>
                    </td>
                    <td>
                      {s?.name ?? "—"}
                      <div className="text-xs text-muted">
                        {classMap.get(p.classId)?.name} · রোল {s?.roll ? bnDigits(s.roll) : "—"}
                      </div>
                    </td>
                    <td className="text-xs">{p.items.map((i) => (i.month ? `${i.headName} (${bnMonth(i.month)})` : i.headName)).join(", ")}</td>
                    <td className="text-right font-medium">{taka(p.total)}</td>
                    <td className="no-print text-right">
                      {can("feesCancel") && (
                        <Button size="sm" variant="ghost" className="text-accent-600" onClick={() => void del(p.id, p.receiptNo)}>
                          বাতিল
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
              <tr>
                <td colSpan={4} className="text-right font-semibold">
                  সর্বমোট
                </td>
                <td className="text-right font-bold">{taka(total)}</td>
                <td className="no-print"></td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ------------------------------ Dues ------------------------------ */

function Dues() {
  const { school } = useApp();
  const { query } = useRoute();
  const { toast } = useUi();
  const classes = useClasses();
  const classMap = useClassMap();
  const classId = query.get("class") || "";
  const year = school?.academicYear || new Date().getFullYear();
  const students = useTable("students");
  const heads = useTable("feeHeads");
  const payments = useTable("payments");

  const rows = useMemo(() => {
    if (!students || !heads || !payments) return null;
    const byStudent = new Map<string, Payment[]>();
    for (const p of payments) {
      const list = byStudent.get(p.studentId);
      if (list) list.push(p);
      else byStudent.set(p.studentId, [p]);
    }
    const active = students.filter((s) => s.status === "active" && (!classId || s.classId === classId));
    return active
      .map((s) => {
        const d = dueMonths(s, heads, byStudent.get(s.id) ?? [], year);
        return { s, months: [...new Set(d.map((x) => x.month))].sort(), amount: d.reduce((a, x) => a + x.amount, 0) };
      })
      .filter((r) => r.amount > 0)
      .sort((a, b) => (classMap.get(a.s.classId)?.order ?? 0) - (classMap.get(b.s.classId)?.order ?? 0) || (a.s.roll || 1e9) - (b.s.roll || 1e9));
  }, [students, heads, payments, classId, year, classMap]);

  if (!rows || !classes) return <Loading />;
  const total = rows.reduce((a, r) => a + r.amount, 0);

  async function exportCsv() {
    const out: (string | number)[][] = [["শ্রেণি", "রোল", "নাম", "অভিভাবকের ফোন", "বকেয়া মাস", "টাকা"]];
    for (const r of rows!) out.push([classMap.get(r.s.classId)?.name ?? "", r.s.roll || "", r.s.name, r.s.guardianPhone, r.months.join(" "), r.amount]);
    await saveTextFile(`dues-${year}.csv`, toCsv(out), "text/csv").catch((err: unknown) => toast(errorText(err), "error"));
  }

  return (
    <div>
      <div className="no-print card mb-4 flex flex-wrap items-end gap-3 p-3">
        <Field label="শ্রেণি" className="min-w-52">
          <Select value={classId} onChange={(e) => setQuery({ class: e.target.value })} options={classOptions(classes)} placeholder="সব শ্রেণি" />
        </Field>
        <Button onClick={() => void exportCsv()}>CSV</Button>
        <p className="pb-2 text-sm text-muted">শিক্ষাবর্ষ {bnDigits(year)} · চলতি মাস পর্যন্ত হিসাব</p>
      </div>
      <PrintHeader school={school} title={`বকেয়া তালিকা — ${bnDigits(year)}`} subtitle={classId ? classMap.get(classId)?.name : "সকল শ্রেণি"} />
      <div className="mb-3 flex gap-2 text-sm">
        <span className="chip font-semibold text-accent-600">মোট বকেয়া: {taka(total)}</span>
        <span className="chip">{bnDigits(rows.length)} জন শিক্ষার্থী</span>
      </div>
      {rows.length === 0 ? (
        <Empty title="কোনো বকেয়া নেই" />
      ) : (
        <div className="card overflow-x-auto print-clean">
          <table className="tbl">
            <thead>
              <tr>
                <th>শ্রেণি</th>
                <th>রোল</th>
                <th>নাম</th>
                <th>ফোন</th>
                <th>বকেয়া মাস</th>
                <th className="text-right">টাকা</th>
                <th className="no-print"></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.s.id}>
                  <td className="whitespace-nowrap">
                    {classMap.get(r.s.classId)?.name} {r.s.section && `(${r.s.section})`}
                  </td>
                  <td>{r.s.roll ? bnDigits(r.s.roll) : "—"}</td>
                  <td className="font-medium">{r.s.name}</td>
                  <td>{r.s.guardianPhone}</td>
                  <td className="text-xs">
                    {bnDigits(r.months.length)} মাস: {r.months.map((m) => BN_MONTHS[Number(m.slice(5)) - 1]).join(", ")}
                  </td>
                  <td className="text-right font-semibold text-accent-600">{taka(r.amount)}</td>
                  <td className="no-print text-right">
                    <a href={href("/fees", { student: r.s.id })} className="btn btn-sm btn-primary no-underline">
                      আদায়
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ------------------------------ Heads ------------------------------ */

interface HeadForm {
  id?: string;
  name: string;
  monthly: boolean;
  defaultAmount: string;
  classAmounts: Record<string, string>;
  order: string;
}

function Heads() {
  const heads = useTable("feeHeads");
  const classes = useClasses();
  const [edit, setEdit] = useState<HeadForm | null>(null);
  const { toast, confirm } = useUi();

  if (!heads || !classes) return <Loading />;
  const sorted = heads.slice().sort((a, b) => a.order - b.order);

  function open(h?: FeeHead) {
    setEdit(
      h
        ? { id: h.id, name: h.name, monthly: h.monthly, defaultAmount: String(h.defaultAmount), classAmounts: Object.fromEntries(Object.entries(h.classAmounts ?? {}).map(([k, v]) => [k, String(v)])), order: String(h.order) }
        : { name: "", monthly: false, defaultAmount: "0", classAmounts: {}, order: String(sorted.length + 1) },
    );
  }

  async function submit() {
    if (!edit) return;
    const def = parseNumber(edit.defaultAmount);
    if (!edit.name.trim()) return toast("ফি এর নাম দিন", "error");
    if (!(def >= 0)) return toast("সঠিক পরিমাণ দিন", "error");
    const classAmounts: Record<string, number> = {};
    for (const [k, v] of Object.entries(edit.classAmounts)) {
      if (v.trim() === "") continue;
      const n = parseNumber(v);
      if (!(n >= 0)) return toast("শ্রেণিভিত্তিক পরিমাণ সঠিক নয়", "error");
      classAmounts[k] = n;
    }
    await save("feeHeads", { id: edit.id, name: edit.name.trim(), monthly: edit.monthly, defaultAmount: def, classAmounts, order: parseNumber(edit.order) || 1 });
    setEdit(null);
    toast("সংরক্ষণ হয়েছে");
  }

  async function del(h: FeeHead) {
    if (!(await confirm({ title: "ফি মুছবেন?", message: `${h.name} মুছে যাবে। আগের রসিদগুলো ঠিক থাকবে।`, danger: true, confirmLabel: "মুছুন" }))) return;
    await remove("feeHeads", h.id);
  }

  return (
    <div>
      <div className="mb-3 flex justify-end">
        <Button variant="primary" onClick={() => open()}>
          <Icon name="plus" className="h-4 w-4" />
          নতুন ফি
        </Button>
      </div>
      {sorted.length === 0 ? (
        <Empty title="কোনো ফি নির্ধারণ করা নেই" />
      ) : (
        <div className="card overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>ফি এর নাম</th>
                <th>ধরন</th>
                <th className="text-right">সাধারণ পরিমাণ</th>
                <th>শ্রেণিভিত্তিক</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((h) => (
                <tr key={h.id}>
                  <td className="font-medium">{h.name}</td>
                  <td>{h.monthly ? <span className="badge bg-brand-100 text-brand-800">মাসিক</span> : <span className="badge bg-[#eee] text-muted">এককালীন</span>}</td>
                  <td className="text-right">{taka(h.defaultAmount)}</td>
                  <td className="text-xs text-muted">
                    {Object.entries(h.classAmounts ?? {})
                      .map(([cid, v]) => `${classes.find((c) => c.id === cid)?.name ?? "?"}: ${bnDigits(v)}`)
                      .join(", ") || "—"}
                  </td>
                  <td className="text-right whitespace-nowrap">
                    <Button size="sm" variant="ghost" onClick={() => open(h)}>
                      এডিট
                    </Button>
                    <Button size="sm" variant="ghost" className="text-accent-600" onClick={() => void del(h)}>
                      মুছুন
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Modal
        open={!!edit}
        wide
        title={edit?.id ? "ফি এডিট" : "নতুন ফি"}
        onClose={() => setEdit(null)}
        footer={
          <>
            <Button onClick={() => setEdit(null)}>বাতিল</Button>
            <Button variant="primary" onClick={() => void submit()}>
              সংরক্ষণ
            </Button>
          </>
        }
      >
        {edit && (
          <div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="ফি এর নাম" required className="sm:col-span-2">
                <Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} autoFocus />
              </Field>
              <Field label="ক্রম">
                <Input value={edit.order} onChange={(e) => setEdit({ ...edit, order: e.target.value })} inputMode="numeric" />
              </Field>
              <Field label="সাধারণ পরিমাণ (টাকা)" hint="শ্রেণিভিত্তিক না দিলে এটি প্রযোজ্য">
                <Input value={edit.defaultAmount} onChange={(e) => setEdit({ ...edit, defaultAmount: e.target.value })} inputMode="decimal" />
              </Field>
              <div className="flex items-end pb-2 sm:col-span-2">
                <Checkbox label="মাসিক ফি (প্রতি মাসে বকেয়া হিসাব হবে)" checked={edit.monthly} onChange={(v) => setEdit({ ...edit, monthly: v })} />
              </div>
            </div>
            <p className="mb-2 mt-4 text-sm font-medium">শ্রেণিভিত্তিক পরিমাণ (খালি রাখলে সাধারণ পরিমাণ)</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {classes.map((c) => (
                <Field key={c.id} label={c.name}>
                  <Input value={edit.classAmounts[c.id] ?? ""} onChange={(e) => setEdit({ ...edit, classAmounts: { ...edit.classAmounts, [c.id]: e.target.value } })} inputMode="decimal" placeholder={edit.defaultAmount} />
                </Field>
              ))}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
