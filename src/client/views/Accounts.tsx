"use client";

import { useMemo, useState } from "react";
import { bnDate, bnMonth, compareText, parseNumber, taka, thisMonth, todayISO } from "@/lib/bn";
import type { PayMethod, Transaction } from "@/lib/types";
import { useApp } from "../context";
import { useTable } from "../hooks";
import { Icon } from "../icons";
import { PrintButton, PrintHeader } from "../print";
import { remove, save } from "../repo";
import { setQuery, useRoute } from "../router";
import { Button, Card, Empty, Field, Input, Loading, Modal, PageHeader, Select, Stat, errorText, useUi } from "../ui";
import { METHOD_OPTIONS, SALARY_CATEGORY } from "./Staff";

const INCOME_CATS = ["অনুদান", "সরকারি বরাদ্দ", "বই/খাতা বিক্রি", "ভাড়া আয়", "অন্যান্য আয়"];
const EXPENSE_CATS = [SALARY_CATEGORY, "বিদ্যুৎ বিল", "পানি/গ্যাস বিল", "ইন্টারনেট/ফোন", "বাড়ি ভাড়া", "স্টেশনারি", "মেরামত ও রক্ষণাবেক্ষণ", "অনুষ্ঠান", "পরীক্ষা সংক্রান্ত", "যাতায়াত", "অন্যান্য ব্যয়"];

interface TxForm {
  id?: string;
  date: string;
  type: "income" | "expense";
  category: string;
  amount: string;
  method: PayMethod;
  note: string;
  staffId: string;
  month: string;
}

export default function Accounts() {
  const { school } = useApp();
  const { query } = useRoute();
  const month = query.get("month") || thisMonth();
  const transactions = useTable("transactions");
  const payments = useTable("payments");
  const [edit, setEdit] = useState<TxForm | null>(null);
  const { toast, confirm } = useUi();

  const data = useMemo(() => {
    if (!transactions || !payments) return null;
    const tx = transactions.filter((t) => t.date.startsWith(month)).sort((a, b) => a.date.localeCompare(b.date) || a.updatedAt - b.updatedAt);
    const feeTotal = payments.filter((p) => p.date.startsWith(month)).reduce((a, p) => a + p.total, 0);
    const otherIncome = tx.filter((t) => t.type === "income").reduce((a, t) => a + t.amount, 0);
    const expense = tx.filter((t) => t.type === "expense").reduce((a, t) => a + t.amount, 0);
    const byCat = new Map<string, { type: string; amount: number }>();
    for (const t of tx) {
      const k = `${t.type}|${t.category}`;
      byCat.set(k, { type: t.type, amount: (byCat.get(k)?.amount ?? 0) + t.amount });
    }
    return { tx, feeTotal, otherIncome, expense, byCat };
  }, [transactions, payments, month]);

  if (!data) return <Loading />;
  const income = data.feeTotal + data.otherIncome;

  async function submit() {
    if (!edit) return;
    const amount = parseNumber(edit.amount);
    if (!(amount > 0)) return toast("সঠিক পরিমাণ দিন", "error");
    if (!edit.category.trim()) return toast("খাত লিখুন", "error");
    try {
      await save("transactions", { ...edit, category: edit.category.trim(), amount, note: edit.note.trim() });
      setEdit(null);
      toast("সংরক্ষণ হয়েছে");
    } catch (err) {
      toast(errorText(err), "error");
    }
  }

  async function del(t: Transaction) {
    if (!(await confirm({ title: "মুছবেন?", message: `${t.category} — ${taka(t.amount)} এন্ট্রিটি মুছে যাবে।`, danger: true, confirmLabel: "মুছুন" }))) return;
    await remove("transactions", t.id);
  }

  const newTx = (type: "income" | "expense"): TxForm => ({ date: month === thisMonth() ? todayISO() : `${month}-01`, type, category: "", amount: "", method: "cash", note: "", staffId: "", month: "" });
  const cats = [...data.byCat.entries()].sort((a, b) => a[1].type.localeCompare(b[1].type) || compareText(a[0], b[0]));

  return (
    <div>
      <PageHeader
        title="আয়-ব্যয়"
        subtitle="ক্যাশবুক ও মাসিক হিসাব (বেতন-ফি আদায় স্বয়ংক্রিয়ভাবে আয়ে যোগ হয়)"
        actions={
          <>
            <Button variant="primary" onClick={() => setEdit(newTx("income"))}>
              <Icon name="plus" className="h-4 w-4" />
              আয়
            </Button>
            <Button variant="danger" onClick={() => setEdit(newTx("expense"))}>
              <Icon name="plus" className="h-4 w-4" />
              ব্যয়
            </Button>
            <PrintButton />
          </>
        }
      />
      <div className="no-print mb-4 flex items-end gap-3">
        <Field label="মাস">
          <Input type="month" value={month} onChange={(e) => e.target.value && setQuery({ month: e.target.value })} />
        </Field>
      </div>
      <PrintHeader school={school} title={`আয়-ব্যয় বিবরণী — ${bnMonth(month)}`} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="বেতন-ফি আদায়" value={taka(data.feeTotal)} />
        <Stat label="অন্যান্য আয়" value={taka(data.otherIncome)} tone="gold" />
        <Stat label="মোট ব্যয়" value={taka(data.expense)} tone="accent" />
        <Stat label="উদ্বৃত্ত / ঘাটতি" value={taka(income - data.expense)} tone="ink" />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_320px]">
        <Card title="লেনদেন" bodyClassName="p-0 overflow-x-auto" className="print-clean">
          {data.tx.length === 0 ? (
            <div className="p-4">
              <Empty title="এ মাসে কোনো আয়/ব্যয় এন্ট্রি নেই" />
            </div>
          ) : (
            <table className="tbl">
              <thead>
                <tr>
                  <th>তারিখ</th>
                  <th>খাত</th>
                  <th>বিবরণ</th>
                  <th className="text-right">আয়</th>
                  <th className="text-right">ব্যয়</th>
                  <th className="no-print"></th>
                </tr>
              </thead>
              <tbody>
                {data.tx.map((t) => (
                  <tr key={t.id}>
                    <td className="whitespace-nowrap">{bnDate(t.date)}</td>
                    <td>{t.category}</td>
                    <td className="text-sm text-muted">{t.note}</td>
                    <td className="text-right text-brand-800">{t.type === "income" ? taka(t.amount) : ""}</td>
                    <td className="text-right text-accent-600">{t.type === "expense" ? taka(t.amount) : ""}</td>
                    <td className="no-print text-right whitespace-nowrap">
                      <Button size="sm" variant="ghost" onClick={() => setEdit({ ...t, amount: String(t.amount), staffId: t.staffId ?? "", month: t.month ?? "" })}>
                        এডিট
                      </Button>
                      <Button size="sm" variant="ghost" className="text-accent-600" onClick={() => void del(t)}>
                        মুছুন
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
        <Card title="খাতভিত্তিক সারাংশ" bodyClassName="p-0">
          <table className="tbl">
            <tbody>
              <tr>
                <td>বেতন-ফি আদায়</td>
                <td className="text-right text-brand-800">{taka(data.feeTotal)}</td>
              </tr>
              {cats.map(([k, v]) => (
                <tr key={k}>
                  <td>{k.split("|")[1]}</td>
                  <td className={v.type === "income" ? "text-right text-brand-800" : "text-right text-accent-600"}>
                    {v.type === "expense" ? "- " : ""}
                    {taka(v.amount)}
                  </td>
                </tr>
              ))}
              <tr>
                <td className="font-semibold">নিট</td>
                <td className="text-right font-bold">{taka(income - data.expense)}</td>
              </tr>
            </tbody>
          </table>
        </Card>
      </div>
      <Modal
        open={!!edit}
        title={edit ? `${edit.id ? "এডিট" : "নতুন"} ${edit.type === "income" ? "আয়" : "ব্যয়"}` : ""}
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
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="ধরন">
              <Select
                value={edit.type}
                onChange={(e) => setEdit({ ...edit, type: e.target.value as TxForm["type"] })}
                options={[
                  { value: "income", label: "আয়" },
                  { value: "expense", label: "ব্যয়" },
                ]}
              />
            </Field>
            <Field label="তারিখ">
              <Input type="date" value={edit.date} onChange={(e) => e.target.value && setEdit({ ...edit, date: e.target.value })} />
            </Field>
            <Field label="খাত" required>
              <Input value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })} list="tx-cats" autoFocus />
              <datalist id="tx-cats">
                {(edit.type === "income" ? INCOME_CATS : EXPENSE_CATS).map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </Field>
            <Field label="টাকার পরিমাণ" required>
              <Input value={edit.amount} onChange={(e) => setEdit({ ...edit, amount: e.target.value })} inputMode="decimal" />
            </Field>
            <Field label="মাধ্যম">
              <Select value={edit.method} onChange={(e) => setEdit({ ...edit, method: e.target.value as PayMethod })} options={METHOD_OPTIONS} />
            </Field>
            <Field label="বিবরণ">
              <Input value={edit.note} onChange={(e) => setEdit({ ...edit, note: e.target.value })} />
            </Field>
          </div>
        )}
      </Modal>
    </div>
  );
}
