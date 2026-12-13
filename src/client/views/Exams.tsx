"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useState } from "react";
import { bnDate, bnDigits, parseNumber, todayISO } from "@/lib/bn";
import type { Exam } from "@/lib/types";
import { useApp } from "../context";
import { getDb } from "../db";
import { useClasses, useClassMap, useTable } from "../hooks";
import { Icon } from "../icons";
import { remove, save } from "../repo";
import { href } from "../router";
import { Button, Checkbox, Empty, Field, Input, Loading, Modal, PageHeader, Select, errorText, useUi } from "../ui";
import { useCloudLink, WebsiteCloudHint } from "./CloudHint";

const EXAM_NAMES = ["প্রথম সাময়িক পরীক্ষা", "অর্ধবার্ষিক পরীক্ষা", "দ্বিতীয় সাময়িক পরীক্ষা", "বার্ষিক পরীক্ষা", "প্রাক-নির্বাচনী পরীক্ষা", "নির্বাচনী পরীক্ষা", "মডেল টেস্ট", "মাসিক পরীক্ষা", "ক্লাস টেস্ট"];

interface ExamForm {
  id?: string;
  name: string;
  year: string;
  startDate: string;
  classIds: string[];
}

export default function Exams() {
  const { school, can } = useApp();
  const exams = useTable("exams");
  const classes = useClasses();
  const classMap = useClassMap();
  const [year, setYear] = useState(String(school?.academicYear || new Date().getFullYear()));
  const [edit, setEdit] = useState<ExamForm | null>(null);
  const { toast, confirm } = useUi();
  const link = useCloudLink();
  const markCounts = useLiveQuery(async () => {
    const rows = await getDb().marks.toArray();
    const m = new Map<string, number>();
    for (const r of rows) if (!r.deleted) m.set(`${r.examId}|${r.classId}`, (m.get(`${r.examId}|${r.classId}`) ?? 0) + 1);
    return m;
  }, []);

  const list = useMemo(() => (exams ?? []).filter((e) => String(e.year) === year).sort((a, b) => (a.startDate || "").localeCompare(b.startDate || "")), [exams, year]);
  const years = useMemo(() => {
    const set = new Set<number>([Number(year), new Date().getFullYear(), ...(exams ?? []).map((e) => e.year)]);
    return [...set].filter(Boolean).sort((a, b) => b - a);
  }, [exams, year]);

  if (!exams || !classes || !markCounts) return <Loading />;

  async function submit() {
    if (!edit) return;
    const y = parseNumber(edit.year);
    if (!edit.name.trim()) return toast("পরীক্ষার নাম দিন", "error");
    if (!(y > 1990 && y < 2200)) return toast("সঠিক সাল দিন", "error");
    if (edit.classIds.length === 0) return toast("অন্তত একটি শ্রেণি নির্বাচন করুন", "error");
    try {
      await save("exams", { id: edit.id, name: edit.name.trim(), year: y, startDate: edit.startDate, classIds: edit.classIds });
      setYear(String(y));
      setEdit(null);
      toast("সংরক্ষণ হয়েছে");
    } catch (err) {
      toast(errorText(err), "error");
    }
  }

  async function del(e: Exam) {
    if (!(await confirm({ title: "পরীক্ষা মুছবেন?", message: `${e.name} এবং এর সব নম্বর মুছে যাবে।`, danger: true, confirmLabel: "মুছুন" }))) return;
    const marks = await getDb().marks.where("examId").equals(e.id).toArray();
    for (const m of marks) if (!m.deleted) await remove("marks", m.id);
    await remove("exams", e.id);
    toast("মুছে ফেলা হয়েছে");
  }

  const canManage = can("examsManage");
  const canMarks = can("exams");

  async function togglePublish(e: Exam) {
    const next = !e.published;
    const ok = await confirm(
      next
        ? { title: "ফলাফল প্রকাশ করবেন?", message: `${e.name} (${bnDigits(e.year)}) — শিক্ষার্থীরা ওয়েবসাইটে রোল ও আইডি দিয়ে নিজের ফলাফল দেখতে পারবে। নম্বর পরে বদলালে ওয়েবসাইটেও বদলে যাবে।`, confirmLabel: "প্রকাশ করুন" }
        : { title: "প্রকাশ বন্ধ করবেন?", message: `${e.name}-এর ফলাফল আর ওয়েবসাইটে দেখা যাবে না।`, confirmLabel: "বন্ধ করুন", danger: true },
    );
    if (!ok) return;
    try {
      await save("exams", { id: e.id, published: next });
      if (!next) toast("প্রকাশ বন্ধ করা হয়েছে");
      else if (link?.linked) toast("ফলাফল প্রকাশ করা হয়েছে — ক্লাউডে ব্যাকআপ হলেই ওয়েবসাইটে দেখা যাবে");
      else toast("প্রকাশ চিহ্নিত হয়েছে, কিন্তু ক্লাউড ব্যাকআপ চালু না করা পর্যন্ত ওয়েবসাইটে দেখা যাবে না", "info");
    } catch (err) {
      toast(errorText(err), "error");
    }
  }

  return (
    <div>
      <PageHeader
        title="পরীক্ষা ও ফলাফল"
        subtitle="পরীক্ষা তৈরি, নম্বর প্রদান, GPA সহ ফলাফল ও মার্কশিট"
        actions={
          <>
            <Select className="!w-28" value={year} onChange={(e) => setYear(e.target.value)} options={years.map((y) => ({ value: String(y), label: bnDigits(y) }))} />
            {canManage && (
              <Button variant="primary" onClick={() => setEdit({ name: "", year, startDate: todayISO(), classIds: classes.map((c) => c.id) })}>
                <Icon name="plus" className="h-4 w-4" />
                নতুন পরীক্ষা
              </Button>
            )}
          </>
        }
      />
      {exams?.some((e) => e.published) && <WebsiteCloudHint link={link} what="প্রকাশ করা ফলাফল" />}
      {list.length === 0 ? (
        <Empty title={`${bnDigits(year)} সালে কোনো পরীক্ষা নেই`}>{canManage && "উপরের 'নতুন পরীক্ষা' বাটনে চাপ দিন"}</Empty>
      ) : (
        <div className="space-y-4">
          {list.map((e) => (
            <section key={e.id} className="card">
              <div className="card-head">
                <div>
                  <h2 className="card-title">{e.name}</h2>
                  <p className="text-xs text-muted">
                    {bnDigits(e.year)}
                    {e.startDate && ` · শুরু ${bnDate(e.startDate)}`}
                  </p>
                </div>
                {(canManage || e.published) && (
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {e.published && <span className="badge bg-brand-100 text-brand-800">ওয়েবসাইটে প্রকাশিত</span>}
                    {canManage && (
                      <>
                    <Button size="sm" variant={e.published ? "secondary" : "primary"} onClick={() => void togglePublish(e)}>
                      {e.published ? "প্রকাশ বন্ধ" : "ফলাফল প্রকাশ"}
                    </Button>
                    <Button size="sm" onClick={() => setEdit({ id: e.id, name: e.name, year: String(e.year), startDate: e.startDate, classIds: e.classIds })}>
                      এডিট
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => void del(e)}>
                      মুছুন
                    </Button>
                      </>
                    )}
                  </div>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="tbl">
                  <tbody>
                    {e.classIds
                      .map((cid) => classMap.get(cid))
                      .filter((c): c is NonNullable<typeof c> => !!c)
                      .sort((a, b) => a.order - b.order)
                      .map((c) => (
                        <tr key={c.id}>
                          <td className="font-medium">{c.name}</td>
                          <td className="text-sm text-muted">{bnDigits(markCounts.get(`${e.id}|${c.id}`) ?? 0)} জনের নম্বর দেওয়া হয়েছে</td>
                          <td className="text-right whitespace-nowrap">
                            {canMarks && (
                              <a href={href("/exams/marks", { exam: e.id, class: c.id })} className="btn btn-sm btn-primary mr-2 no-underline">
                                নম্বর দিন
                              </a>
                            )}
                            <a href={href("/exams/results", { exam: e.id, class: c.id })} className="btn btn-sm btn-secondary no-underline">
                              ফলাফল
                            </a>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
        </div>
      )}
      <Modal
        open={!!edit}
        title={edit?.id ? "পরীক্ষা এডিট" : "নতুন পরীক্ষা"}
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
          <div className="grid gap-3">
            <Field label="পরীক্ষার নাম" required>
              <Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} list="exam-names" autoFocus />
              <datalist id="exam-names">
                {EXAM_NAMES.map((n) => (
                  <option key={n} value={n} />
                ))}
              </datalist>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="সাল">
                <Input value={edit.year} onChange={(e) => setEdit({ ...edit, year: e.target.value })} inputMode="numeric" />
              </Field>
              <Field label="শুরুর তারিখ">
                <Input type="date" value={edit.startDate} onChange={(e) => setEdit({ ...edit, startDate: e.target.value })} />
              </Field>
            </div>
            <div>
              <p className="label">যেসব শ্রেণির পরীক্ষা</p>
              <div className="grid grid-cols-2 gap-1.5 rounded border border-line p-2 sm:grid-cols-3">
                {classes.map((c) => (
                  <Checkbox
                    key={c.id}
                    label={c.name}
                    checked={edit.classIds.includes(c.id)}
                    onChange={(v) => setEdit({ ...edit, classIds: v ? [...edit.classIds, c.id] : edit.classIds.filter((x) => x !== c.id) })}
                  />
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
