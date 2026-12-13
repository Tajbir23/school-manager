"use client";

import { useMemo, useState } from "react";
import { bnDigits, compareText } from "@/lib/bn";
import type { Student } from "@/lib/types";
import { can } from "../auth";
import { useApp } from "../context";
import { classOptions, sectionOptions, sortStudents, useClasses, useClassMap, useTable } from "../hooks";
import { Icon } from "../icons";
import { PrintButton, PrintHeader } from "../print";
import { saveTextFile, toCsv } from "../platform";
import { saveMany } from "../repo";
import { href, navigate, setQuery, useRoute } from "../router";
import { Button, Checkbox, Empty, Field, Input, Loading, Modal, PageHeader, Select, errorText, useUi } from "../ui";

export default function Students() {
  const { user, school } = useApp();
  const { query } = useRoute();
  const students = useTable("students");
  const classes = useClasses();
  const classMap = useClassMap();
  const classId = query.get("class") ?? "";
  const section = query.get("section") ?? "";
  const status = query.get("status") ?? "active";
  const [search, setSearch] = useState(query.get("q") ?? "");
  const [promote, setPromote] = useState(false);
  const { toast } = useUi();

  const list = useMemo(() => {
    if (!students) return [];
    const q = search.trim().toLowerCase();
    const filtered = students.filter((s) => {
      if (status !== "all" && s.status !== status) return false;
      if (classId && s.classId !== classId) return false;
      if (section && s.section !== section) return false;
      if (!q) return true;
      return [s.name, s.nameEn, s.studentId, String(s.roll), s.guardianPhone, s.fatherName, bnDigits(s.roll)].some((v) => (v ?? "").toLowerCase().includes(q));
    });
    if (classId) return sortStudents(filtered);
    return filtered.sort((a, b) => (classMap.get(a.classId)?.order ?? 999) - (classMap.get(b.classId)?.order ?? 999) || (a.roll || 1e9) - (b.roll || 1e9) || compareText(a.name, b.name));
  }, [students, status, classId, section, search, classMap]);

  if (!students || !classes) return <Loading />;
  const cls = classMap.get(classId);

  async function exportCsv() {
    const rows = [["আইডি", "রোল", "নাম", "Name", "শ্রেণি", "শাখা", "পিতা", "মাতা", "অভিভাবকের ফোন", "জন্ম তারিখ", "লিঙ্গ", "ধর্ম", "রক্তের গ্রুপ", "ঠিকানা", "অবস্থা"]];
    for (const s of list) {
      rows.push([s.studentId, String(s.roll ?? ""), s.name, s.nameEn, classMap.get(s.classId)?.name ?? "", s.section, s.fatherName, s.motherName, s.guardianPhone, s.dob, s.gender === "male" ? "ছেলে" : s.gender === "female" ? "মেয়ে" : "অন্যান্য", s.religion, s.bloodGroup, s.address, s.status === "active" ? "সক্রিয়" : "নিষ্ক্রিয়"]);
    }
    try {
      await saveTextFile(`students-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(rows), "text/csv");
    } catch (err) {
      toast(errorText(err), "error");
    }
  }

  return (
    <div>
      <PageHeader
        title="শিক্ষার্থী"
        subtitle={`মোট ${bnDigits(list.length)} জন`}
        actions={
          <>
            {can(user.role, "studentsEdit") && (
              <a href={href("/students/edit")} className="btn btn-primary no-underline">
                <Icon name="plus" className="h-4 w-4" />
                নতুন শিক্ষার্থী
              </a>
            )}
            <a href={href("/students/idcards", { class: classId, section })} className="btn btn-secondary no-underline">
              আইডি কার্ড
            </a>
            {can(user.role, "studentsEdit") && <Button onClick={() => setPromote(true)}>শ্রেণি উন্নীত</Button>}
            <Button onClick={() => void exportCsv()}>
              <Icon name="download" className="h-4 w-4" />
              Excel (CSV)
            </Button>
            <PrintButton />
          </>
        }
      />

      <div className="no-print card mb-4 grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="শ্রেণি">
          <Select value={classId} onChange={(e) => setQuery({ class: e.target.value, section: "" })} options={classOptions(classes)} placeholder="সব শ্রেণি" />
        </Field>
        <Field label="শাখা">
          <Select value={section} onChange={(e) => setQuery({ section: e.target.value })} options={sectionOptions(cls)} placeholder="সব শাখা" disabled={!cls} />
        </Field>
        <Field label="অবস্থা">
          <Select
            value={status}
            onChange={(e) => setQuery({ status: e.target.value === "active" ? "" : e.target.value })}
            options={[
              { value: "active", label: "সক্রিয়" },
              { value: "inactive", label: "নিষ্ক্রিয় / চলে গেছে" },
              { value: "all", label: "সবাই" },
            ]}
          />
        </Field>
        <Field label="খুঁজুন">
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="নাম, আইডি, রোল, ফোন…" />
        </Field>
      </div>

      <PrintHeader school={school} title="শিক্ষার্থী তালিকা" subtitle={cls ? `${cls.name}${section ? ` (${section})` : ""}` : undefined} />

      {list.length === 0 ? (
        <Empty title="কোনো শিক্ষার্থী পাওয়া যায়নি">
          {can(user.role, "studentsEdit") && <a href={href("/students/edit", { class: classId })}>নতুন শিক্ষার্থী যোগ করুন</a>}
        </Empty>
      ) : (
        <div className="card overflow-x-auto print-clean">
          <table className="tbl">
            <thead>
              <tr>
                <th className="no-print w-12"></th>
                <th>রোল</th>
                <th>নাম</th>
                <th>আইডি</th>
                <th>শ্রেণি</th>
                <th>পিতার নাম</th>
                <th>ফোন</th>
                <th className="no-print"></th>
              </tr>
            </thead>
            <tbody>
              {list.map((s) => (
                <tr key={s.id} className="cursor-pointer" onClick={() => navigate("/students/view", { id: s.id })}>
                  <td className="no-print">
                    <Avatar s={s} />
                  </td>
                  <td>{s.roll ? bnDigits(s.roll) : "—"}</td>
                  <td>
                    <span className="font-medium text-brand-900">{s.name}</span>
                    {s.status !== "active" && <span className="badge ml-2 bg-[#eee] text-muted">নিষ্ক্রিয়</span>}
                    {s.nameEn && <div className="text-xs text-muted">{s.nameEn}</div>}
                  </td>
                  <td>{s.studentId}</td>
                  <td className="whitespace-nowrap">
                    {classMap.get(s.classId)?.name ?? "—"}
                    {s.section && ` (${s.section})`}
                  </td>
                  <td>{s.fatherName}</td>
                  <td>{s.guardianPhone}</td>
                  <td className="no-print text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                    {can(user.role, "studentsEdit") && (
                      <a href={href("/students/edit", { id: s.id })} className="btn btn-sm btn-ghost no-underline">
                        এডিট
                      </a>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <PromoteModal open={promote} onClose={() => setPromote(false)} students={students} />
    </div>
  );
}

export function Avatar({ s, size = "h-9 w-9" }: { s: Pick<Student, "photo" | "name">; size?: string }) {
  if (s.photo) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={s.photo} alt="" className={`${size} rounded-full border border-line object-cover`} />;
  }
  return <span className={`${size} flex items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-800`}>{(s.name || "?").slice(0, 1)}</span>;
}

/** Year-end promotion: move selected students of one class to the next class / session. */
function PromoteModal({ open, onClose, students }: { open: boolean; onClose: () => void; students: Student[] }) {
  const classes = useClasses();
  const { toast } = useUi();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [toSection, setToSection] = useState("");
  const [session, setSession] = useState(String(new Date().getFullYear() + (new Date().getMonth() >= 9 ? 1 : 0)));
  const [keepRoll, setKeepRoll] = useState(true);
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const fromList = useMemo(() => sortStudents(students.filter((s) => s.classId === from && s.status === "active")), [students, from]);
  const toCls = classes?.find((c) => c.id === to);

  async function run() {
    const chosen = fromList.filter((s) => !excluded.has(s.id));
    if (!to || chosen.length === 0) return;
    setBusy(true);
    try {
      const year = Number(session) || new Date().getFullYear();
      await saveMany(
        "students",
        chosen.map((s) => ({ id: s.id, classId: to, section: toSection || toCls?.sections[0] || "", session: year, roll: keepRoll ? s.roll : 0 })),
      );
      toast(`${bnDigits(chosen.length)} জন শিক্ষার্থী উন্নীত হয়েছে`);
      setExcluded(new Set());
      onClose();
    } catch (err) {
      toast(errorText(err), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="শ্রেণি উন্নীত (প্রমোশন)"
      wide
      footer={
        <>
          <Button onClick={onClose}>বাতিল</Button>
          <Button variant="primary" busy={busy} disabled={!from || !to || from === to} onClick={() => void run()}>
            উন্নীত করুন ({bnDigits(fromList.length - excluded.size)} জন)
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="বর্তমান শ্রেণি">
          <Select value={from} onChange={(e) => setFrom(e.target.value)} options={classOptions(classes)} placeholder="নির্বাচন করুন" />
        </Field>
        <Field label="নতুন শ্রেণি">
          <Select value={to} onChange={(e) => setTo(e.target.value)} options={classOptions(classes)} placeholder="নির্বাচন করুন" />
        </Field>
        <Field label="নতুন শাখা">
          <Select value={toSection} onChange={(e) => setToSection(e.target.value)} options={sectionOptions(toCls)} placeholder="প্রথম শাখা" />
        </Field>
        <Field label="নতুন সেশন (সাল)">
          <Input value={session} onChange={(e) => setSession(e.target.value)} inputMode="numeric" />
        </Field>
      </div>
      <div className="mt-3">
        <Checkbox label="রোল নম্বর আগের মতো রাখুন (না দিলে রোল খালি হবে, পরে মেধাক্রম অনুযায়ী দিন)" checked={keepRoll} onChange={setKeepRoll} />
      </div>
      {from && (
        <div className="mt-3 max-h-64 overflow-y-auto rounded border border-line">
          {fromList.length === 0 ? (
            <p className="p-3 text-sm text-muted">এই শ্রেণিতে কোনো সক্রিয় শিক্ষার্থী নেই</p>
          ) : (
            fromList.map((s) => (
              <div key={s.id} className="border-b border-line px-3 py-1.5 last:border-0">
                <Checkbox
                  label={`${s.roll ? bnDigits(s.roll) + ". " : ""}${s.name}`}
                  checked={!excluded.has(s.id)}
                  onChange={(v) => {
                    const next = new Set(excluded);
                    if (v) next.delete(s.id);
                    else next.add(s.id);
                    setExcluded(next);
                  }}
                />
              </div>
            ))
          )}
        </div>
      )}
      <p className="mt-2 text-xs text-muted">যারা ফেল করেছে তাদের টিক তুলে দিন — তারা আগের শ্রেণিতেই থাকবে।</p>
    </Modal>
  );
}
