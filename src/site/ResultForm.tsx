"use client";

import { useState } from "react";
import { bnDigits } from "@/lib/bn";

interface Props {
  exams: { id: string; name: string; year: number; classIds: string[] }[];
  classes: { id: string; name: string }[];
  initial: { exam: string; class: string; roll: string; id: string };
}

/** Plain GET form (works without JavaScript); with JavaScript the class list follows the exam. */
export function ResultForm({ exams, classes, initial }: Props) {
  const [exam, setExam] = useState(exams.some((e) => e.id === initial.exam) ? initial.exam : (exams[0]?.id ?? ""));
  const allowed = new Set(exams.find((e) => e.id === exam)?.classIds ?? []);
  const options = classes.filter((c) => allowed.has(c.id));
  const [cls, setCls] = useState(initial.class);
  const classValue = options.some((c) => c.id === cls) ? cls : "";

  return (
    <form method="get" action="/result" className="card no-print grid gap-3 p-4 sm:grid-cols-2 md:p-5 lg:grid-cols-[2fr_1.4fr_1fr_1.4fr_auto]">
      <label className="block">
        <span className="label">পরীক্ষা</span>
        <select name="exam" className="input" value={exam} onChange={(e) => setExam(e.target.value)} required>
          {exams.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name} — {bnDigits(e.year)}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="label">শ্রেণি</span>
        <select name="class" className="input" value={classValue} onChange={(e) => setCls(e.target.value)} required>
          <option value="">নির্বাচন করুন</option>
          {options.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="label">রোল</span>
        <input name="roll" className="input" defaultValue={initial.roll} inputMode="numeric" autoComplete="off" required maxLength={6} />
      </label>
      <label className="block">
        <span className="label">শিক্ষার্থী আইডি</span>
        <input name="id" className="input" defaultValue={initial.id} autoComplete="off" required maxLength={40} placeholder="আইডি কার্ডে লেখা" />
      </label>
      <div className="flex items-end">
        <button type="submit" className="btn btn-primary w-full !py-2">
          ফলাফল দেখুন
        </button>
      </div>
    </form>
  );
}
