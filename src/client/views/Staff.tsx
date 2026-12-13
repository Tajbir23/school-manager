"use client";

import { useMemo, useState } from "react";
import { bnDate, bnDigits, bnMonth, compareText, parseNumber, taka, thisMonth, todayISO } from "@/lib/bn";
import type { PayMethod, Staff as StaffT } from "@/lib/types";
import { useApp } from "../context";
import { useTable } from "../hooks";
import { Icon } from "../icons";
import { compressImage } from "../image";
import { PrintButton, PrintHeader } from "../print";
import { remove, save } from "../repo";
import { Button, Empty, Field, Input, Loading, Modal, PageHeader, Select, Tabs, errorText, useUi } from "../ui";
import { Avatar } from "./Students";

export const SALARY_CATEGORY = "শিক্ষক-কর্মচারী বেতন";
export const METHOD_OPTIONS: { value: PayMethod; label: string }[] = [
  { value: "cash", label: "নগদ" },
  { value: "bkash", label: "বিকাশ" },
  { value: "nagad", label: "নগদ (মোবাইল)" },
  { value: "rocket", label: "রকেট" },
  { value: "bank", label: "ব্যাংক" },
];

type Form = { id?: string; name: string; designation: string; kind: "teacher" | "staff"; phone: string; email: string; nid: string; joiningDate: string; salary: string; subject: string; qualification: string; address: string; photo: string; status: "active" | "inactive" };
const EMPTY: Form = { name: "", designation: "সহকারী শিক্ষক", kind: "teacher", phone: "", email: "", nid: "", joiningDate: "", salary: "", subject: "", qualification: "", address: "", photo: "", status: "active" };

export default function Staff() {
  const { school, can } = useApp();
  const canEdit = can("staff");
  const canPay = can("salary");
  const staff = useTable("staff");
  const transactions = useTable("transactions");
  const [picked, setTab] = useState<"list" | "salary">("list");
  const tab = !canEdit ? "salary" : !canPay ? "list" : picked;
  const [form, setForm] = useState<Form | null>(null);
  const [search, setSearch] = useState("");

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (staff ?? [])
      .filter((s) => !q || [s.name, s.designation, s.phone, s.subject].some((v) => (v ?? "").toLowerCase().includes(q)))
      .sort((a, b) => Number(a.status !== "active") - Number(b.status !== "active") || Number(a.kind !== "teacher") - Number(b.kind !== "teacher") || compareText(a.name, b.name));
  }, [staff, search]);

  if (!staff || !transactions) return <Loading />;

  return (
    <div>
      <PageHeader
        title="শিক্ষক ও কর্মচারী"
        subtitle={`সক্রিয় ${bnDigits(staff.filter((s) => s.status === "active").length)} জন`}
        actions={
          <>
            {canEdit && (
              <Button variant="primary" onClick={() => setForm({ ...EMPTY })}>
                <Icon name="plus" className="h-4 w-4" />
                নতুন যোগ করুন
              </Button>
            )}
            <PrintButton />
          </>
        }
      />
      {canEdit && canPay && (
        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            { value: "list", label: "তালিকা" },
            { value: "salary", label: "বেতন প্রদান" },
          ]}
        />
      )}
      {tab === "list" ? (
        <>
          <div className="no-print mb-3 max-w-sm">
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="নাম, পদবি, ফোন দিয়ে খুঁজুন…" />
          </div>
          <PrintHeader school={school} title="শিক্ষক ও কর্মচারী তালিকা" />
          {list.length === 0 ? (
            <Empty title="কেউ যোগ করা হয়নি" />
          ) : (
            <div className="card overflow-x-auto print-clean">
              <table className="tbl">
                <thead>
                  <tr>
                    <th className="no-print w-12"></th>
                    <th>নাম</th>
                    <th>পদবি</th>
                    <th>বিষয়</th>
                    <th>মোবাইল</th>
                    <th>যোগদান</th>
                    <th className="text-right">বেতন</th>
                    <th className="no-print"></th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((s) => (
                    <tr key={s.id}>
                      <td className="no-print">
                        <Avatar s={s} />
                      </td>
                      <td>
                        <span className="font-medium">{s.name}</span>
                        {s.status !== "active" && <span className="badge ml-2 bg-[#eee] text-muted">নিষ্ক্রিয়</span>}
                        <div className="text-xs text-muted">{s.kind === "teacher" ? "শিক্ষক" : "কর্মচারী"}</div>
                      </td>
                      <td>{s.designation}</td>
                      <td>{s.subject}</td>
                      <td>{s.phone}</td>
                      <td>{bnDate(s.joiningDate)}</td>
                      <td className="text-right">{s.salary ? taka(s.salary) : "—"}</td>
                      <td className="no-print text-right">
                        {canEdit && (
                          <Button size="sm" variant="ghost" onClick={() => setForm({ ...EMPTY, ...s, salary: s.salary ? String(s.salary) : "" })}>
                            এডিট
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : (
        <SalaryTab staff={staff} />
      )}
      {form && <StaffForm initial={form} onClose={() => setForm(null)} />}
    </div>
  );
}

function StaffForm({ initial, onClose }: { initial: Form; onClose: () => void }) {
  const [f, setF] = useState<Form>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { toast, confirm } = useUi();
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((p) => ({ ...p, [k]: v }));

  async function submit() {
    if (!f.name.trim()) return setError("নাম দিন");
    const salary = f.salary ? parseNumber(f.salary) : 0;
    if (!(salary >= 0)) return setError("সঠিক বেতন দিন");
    setBusy(true);
    try {
      await save("staff", { ...f, name: f.name.trim(), salary });
      toast("সংরক্ষণ হয়েছে");
      onClose();
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  async function del() {
    if (!f.id) return;
    if (!(await confirm({ title: "মুছে ফেলবেন?", message: `${f.name} এর তথ্য মুছে যাবে।`, danger: true, confirmLabel: "মুছুন" }))) return;
    await remove("staff", f.id);
    toast("মুছে ফেলা হয়েছে");
    onClose();
  }

  return (
    <Modal
      open
      wide
      title={f.id ? "তথ্য এডিট" : "নতুন শিক্ষক/কর্মচারী"}
      onClose={onClose}
      footer={
        <>
          {f.id && (
            <Button variant="danger" className="mr-auto" onClick={() => void del()}>
              মুছুন
            </Button>
          )}
          <Button onClick={onClose}>বাতিল</Button>
          <Button variant="primary" busy={busy} onClick={() => void submit()}>
            সংরক্ষণ
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
        <Field label="নাম" required>
          <Input value={f.name} onChange={(e) => set("name", e.target.value)} autoFocus />
        </Field>
        <Field label="ধরন">
          <Select
            value={f.kind}
            onChange={(e) => set("kind", e.target.value as Form["kind"])}
            options={[
              { value: "teacher", label: "শিক্ষক" },
              { value: "staff", label: "কর্মচারী" },
            ]}
          />
        </Field>
        <Field label="পদবি">
          <Input value={f.designation} onChange={(e) => set("designation", e.target.value)} list="designations" />
          <datalist id="designations">
            {["প্রধান শিক্ষক", "সহকারী প্রধান শিক্ষক", "সিনিয়র শিক্ষক", "সহকারী শিক্ষক", "খণ্ডকালীন শিক্ষক", "অফিস সহকারী", "হিসাবরক্ষক", "পিয়ন", "দারোয়ান", "আয়া"].map((d) => (
              <option key={d} value={d} />
            ))}
          </datalist>
        </Field>
        <Field label="বিষয়">
          <Input value={f.subject} onChange={(e) => set("subject", e.target.value)} />
        </Field>
        <Field label="মোবাইল">
          <Input value={f.phone} onChange={(e) => set("phone", e.target.value)} inputMode="tel" />
        </Field>
        <Field label="ইমেইল">
          <Input value={f.email} onChange={(e) => set("email", e.target.value)} type="email" />
        </Field>
        <Field label="জাতীয় পরিচয়পত্র নম্বর">
          <Input value={f.nid} onChange={(e) => set("nid", e.target.value)} inputMode="numeric" />
        </Field>
        <Field label="যোগদানের তারিখ">
          <Input type="date" value={f.joiningDate} onChange={(e) => set("joiningDate", e.target.value)} />
        </Field>
        <Field label="মাসিক বেতন (টাকা)">
          <Input value={f.salary} onChange={(e) => set("salary", e.target.value)} inputMode="decimal" />
        </Field>
        <Field label="শিক্ষাগত যোগ্যতা">
          <Input value={f.qualification} onChange={(e) => set("qualification", e.target.value)} />
        </Field>
        <Field label="ঠিকানা">
          <Input value={f.address} onChange={(e) => set("address", e.target.value)} />
        </Field>
        <Field label="অবস্থা">
          <Select
            value={f.status}
            onChange={(e) => set("status", e.target.value as Form["status"])}
            options={[
              { value: "active", label: "সক্রিয়" },
              { value: "inactive", label: "নিষ্ক্রিয়" },
            ]}
          />
        </Field>
        <Field label="ছবি" className="sm:col-span-2 md:col-span-3">
          <div className="flex items-center gap-3">
            <Avatar s={{ photo: f.photo, name: f.name }} size="h-14 w-14" />
            <label className="btn btn-secondary cursor-pointer">
              ছবি নির্বাচন
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void compressImage(file, 300).then((p) => set("photo", p), (err) => toast(errorText(err), "error"));
                }}
              />
            </label>
          </div>
        </Field>
      </div>
      {error && <p className="mt-3 text-sm text-accent-600">{error}</p>}
    </Modal>
  );
}

function SalaryTab({ staff }: { staff: StaffT[] }) {
  const { can } = useApp();
  const transactions = useTable("transactions");
  const { toast } = useUi();
  const [month, setMonth] = useState(thisMonth());
  const [pay, setPay] = useState<{ staff: StaffT; amount: string; method: PayMethod; date: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const active = staff.filter((s) => s.status === "active").sort((a, b) => compareText(a.name, b.name));
  const paidMap = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of transactions ?? []) {
      if (t.type === "expense" && t.category === SALARY_CATEGORY && t.staffId && t.month === month) m.set(t.staffId, (m.get(t.staffId) ?? 0) + t.amount);
    }
    return m;
  }, [transactions, month]);

  async function submit() {
    if (!pay) return;
    const amount = parseNumber(pay.amount);
    if (!(amount > 0)) return toast("সঠিক পরিমাণ দিন", "error");
    setBusy(true);
    try {
      await save("transactions", { date: pay.date, type: "expense", category: SALARY_CATEGORY, amount, method: pay.method, note: `${pay.staff.name} এর বেতন (${bnMonth(month)})`, staffId: pay.staff.id, month });
      toast("বেতন প্রদান লিপিবদ্ধ হয়েছে");
      setPay(null);
    } catch (err) {
      toast(errorText(err), "error");
    } finally {
      setBusy(false);
    }
  }

  const totalPaid = [...paidMap.values()].reduce((a, b) => a + b, 0);
  const totalSalary = active.reduce((a, s) => a + (s.salary || 0), 0);

  return (
    <div>
      <div className="no-print mb-3 flex flex-wrap items-end gap-3">
        <Field label="মাস">
          <Input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
        </Field>
        <p className="pb-2 text-sm text-muted">
          মোট বেতন {taka(totalSalary)} · প্রদান {taka(totalPaid)} · বাকি {taka(Math.max(0, totalSalary - totalPaid))}
        </p>
      </div>
      {active.length === 0 ? (
        <Empty title="কোনো সক্রিয় শিক্ষক/কর্মচারী নেই" />
      ) : (
        <div className="card overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>নাম</th>
                <th>পদবি</th>
                <th className="text-right">মাসিক বেতন</th>
                <th className="text-right">{bnMonth(month)} এ প্রদান</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {active.map((s) => {
                const paid = paidMap.get(s.id) ?? 0;
                return (
                  <tr key={s.id}>
                    <td className="font-medium">{s.name}</td>
                    <td>{s.designation}</td>
                    <td className="text-right">{taka(s.salary || 0)}</td>
                    <td className="text-right">{paid ? <span className="font-medium text-brand-800">{taka(paid)}</span> : <span className="text-accent-600">বাকি</span>}</td>
                    <td className="text-right">
                      {can("salary") ? (
                        <Button size="sm" variant={paid ? "secondary" : "primary"} onClick={() => setPay({ staff: s, amount: String(Math.max(0, (s.salary || 0) - paid) || ""), method: "cash", date: todayISO() })}>
                          প্রদান
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <Modal
        open={!!pay}
        title={`বেতন প্রদান — ${pay?.staff.name ?? ""}`}
        onClose={() => setPay(null)}
        footer={
          <>
            <Button onClick={() => setPay(null)}>বাতিল</Button>
            <Button variant="primary" busy={busy} onClick={() => void submit()}>
              নিশ্চিত করুন
            </Button>
          </>
        }
      >
        {pay && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="মাস">
              <Input value={bnMonth(month)} disabled />
            </Field>
            <Field label="তারিখ">
              <Input type="date" value={pay.date} onChange={(e) => setPay({ ...pay, date: e.target.value || todayISO() })} />
            </Field>
            <Field label="টাকার পরিমাণ">
              <Input value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} inputMode="decimal" autoFocus />
            </Field>
            <Field label="মাধ্যম">
              <Select value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value as PayMethod })} options={METHOD_OPTIONS} />
            </Field>
          </div>
        )}
      </Modal>
    </div>
  );
}
