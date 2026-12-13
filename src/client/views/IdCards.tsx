"use client";

import { bnDigits } from "@/lib/bn";
import { SCHOOL_LOGO } from "@/lib/school";
import { useApp } from "../context";
import { classOptions, sectionOptions, useClasses, useClassMap, useClassStudents } from "../hooks";
import { PrintButton } from "../print";
import { setQuery, useRoute } from "../router";
import { Empty, Field, Loading, PageHeader, Select } from "../ui";
import { Avatar } from "./Students";

export default function IdCards() {
  const { school } = useApp();
  const { query } = useRoute();
  const classes = useClasses();
  const classMap = useClassMap();
  const classId = query.get("class") || "";
  const section = query.get("section") || "";
  const students = useClassStudents(classId, section);
  const cls = classMap.get(classId);
  const year = school?.academicYear || new Date().getFullYear();

  if (!classes) return <Loading />;

  return (
    <div>
      <PageHeader title="শিক্ষার্থী আইডি কার্ড" subtitle="A4 কাগজে প্রতি পাতায় ১০টি কার্ড" actions={<PrintButton />} />
      <div className="no-print card mb-4 grid gap-3 p-3 sm:grid-cols-3">
        <Field label="শ্রেণি">
          <Select value={classId} onChange={(e) => setQuery({ class: e.target.value, section: "" })} options={classOptions(classes)} placeholder="নির্বাচন করুন" />
        </Field>
        <Field label="শাখা">
          <Select value={section} onChange={(e) => setQuery({ section: e.target.value })} options={sectionOptions(cls)} placeholder="সব শাখা" disabled={!cls} />
        </Field>
      </div>
      {!classId ? (
        <Empty title="শ্রেণি নির্বাচন করুন" />
      ) : !students ? (
        <Loading />
      ) : students.length === 0 ? (
        <Empty title="এই শ্রেণিতে কোনো শিক্ষার্থী নেই" />
      ) : (
        <div className="grid grid-cols-1 justify-items-center gap-3 sm:grid-cols-2 print:grid-cols-2 print:gap-2">
          {students.map((s) => (
            <div key={s.id} className="avoid-break flex overflow-hidden rounded-md border-2 border-brand-800 bg-white" style={{ width: "85.6mm", height: "54mm" }}>
              <div className="flex w-full flex-col">
                <div className="flex items-center gap-1.5 bg-brand-800 px-2 py-1 text-white">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={school?.logo || SCHOOL_LOGO} alt="" className="h-6 w-6 shrink-0 rounded-full bg-white object-contain" />
                  <p className="truncate text-[11px] font-semibold leading-tight">{school?.name}</p>
                </div>
                <div className="flex flex-1 gap-2 px-2 py-1.5">
                  <div className="flex flex-col items-center">
                    <Avatar s={s} size="h-16 w-14 !rounded" />
                    <span className="mt-1 rounded bg-accent-500 px-1.5 text-[9px] font-semibold text-white">ID CARD</span>
                  </div>
                  <div className="min-w-0 text-[10.5px] leading-[1.45]">
                    <p className="truncate text-[12px] font-bold text-brand-900">{s.name}</p>
                    <p>শ্রেণি: {cls?.name}{s.section ? ` (${s.section})` : ""}</p>
                    <p>রোল: {s.roll ? bnDigits(s.roll) : "—"} · সেশন: {bnDigits(s.session || year)}</p>
                    <p>আইডি: {s.studentId}</p>
                    {s.bloodGroup && <p>রক্তের গ্রুপ: {s.bloodGroup}</p>}
                    <p className="truncate">মোবাইল: {s.guardianPhone || "—"}</p>
                  </div>
                </div>
                <div className="flex items-end justify-between border-t border-line px-2 py-0.5 text-[8.5px] text-muted">
                  <span className="truncate">{school?.phone ? `ফোন: ${school.phone}` : school?.address}</span>
                  <span>{school?.headTitle || "প্রধান শিক্ষক"}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
