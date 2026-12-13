import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { bnDateLong, bnDigits, todayISO } from "@/lib/bn";
import { GRADE_SCALE } from "@/lib/grading";
import type { PublicResult } from "@/server/public";
import { PageTitle, SiteFooter, SiteHeader } from "@/site/Chrome";
import { findResult, getSite, logoUrl, type SiteData } from "@/site/data";
import { PrintButton } from "@/site/PrintButton";
import { ResultForm } from "@/site/ResultForm";

export const metadata: Metadata = { title: "ফলাফল" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.slice(0, 120) ?? "";
const fmt = (m: number | null) => (m == null ? "অনুপস্থিত" : bnDigits(Number.isInteger(m) ? m : m.toFixed(1)));

export default async function ResultPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const site = await getSite();
  if (!site.site.showResults) notFound();
  const sp = await searchParams;
  const q = { exam: one(sp.exam), class: one(sp.class), roll: one(sp.roll), id: one(sp.id) };
  const asked = !!(q.roll || q.id);
  const lookup = asked ? await findResult({ examId: q.exam, classId: q.class, roll: q.roll, studentId: q.id }) : null;

  return (
    <div className="min-h-screen bg-paper">
      <SiteHeader site={site} active="result" />
      <PageTitle title="পরীক্ষার ফলাফল" subtitle="পরীক্ষা, শ্রেণি, রোল ও শিক্ষার্থী আইডি দিয়ে নিজের ফলাফল দেখুন" />
      <main className="mx-auto max-w-5xl px-4 py-6">
        {site.exams.length === 0 ? (
          <div className="card p-8 text-center text-muted">এখনো কোনো পরীক্ষার ফলাফল প্রকাশ করা হয়নি।</div>
        ) : (
          <>
            <ResultForm exams={site.exams} classes={site.classes} initial={q} />
            {lookup && lookup.status !== "found" && (
              <div role="alert" className="card mt-4 border-l-4 border-l-accent-500 p-4 text-sm">
                {lookup.status === "invalid"
                  ? "সব ঘর সঠিকভাবে পূরণ করুন।"
                  : lookup.status === "error"
                    ? "এই মুহূর্তে ফলাফল দেখানো যাচ্ছে না। কিছুক্ষণ পরে আবার চেষ্টা করুন।"
                    : "ফলাফল পাওয়া যায়নি। পরীক্ষা, শ্রেণি, রোল ও শিক্ষার্থী আইডি মিলিয়ে আবার চেষ্টা করুন।"}
              </div>
            )}
            {lookup?.status === "found" && <Marksheet site={site} r={lookup.result} />}
          </>
        )}
      </main>
      <SiteFooter site={site} />
    </div>
  );
}

function Marksheet({ site, r }: { site: SiteData; r: PublicResult }) {
  const s = r.student;
  const info: [string, string][] = [
    ["শিক্ষার্থীর নাম", s.name],
    ["পিতার নাম", s.fatherName],
    ["মাতার নাম", s.motherName],
    ["শ্রেণি", r.className + (s.section ? ` (${s.section})` : "")],
    ["রোল", s.roll ? bnDigits(s.roll) : "—"],
    ["শিক্ষার্থী আইডি", bnDigits(s.studentId)],
  ];
  return (
    <>
      <section className="card print-clean mt-5 p-5 md:p-8">
        <div className="flex items-center gap-4 border-b-2 border-brand-800 pb-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logoUrl(site)} alt="" width={72} height={72} className="h-16 w-16 shrink-0 object-contain md:h-[72px] md:w-[72px]" />
          <div className="min-w-0 flex-1 text-center">
            <p className="text-xl font-bold text-brand-900 md:text-2xl">{site.school.name}</p>
            {site.school.address && <p className="text-sm text-muted">{site.school.address}</p>}
            <p className="mt-1 font-semibold">
              ফলাফল পত্র — {r.exam.name} {bnDigits(r.exam.year)}
            </p>
          </div>
          <div className="hidden w-16 md:block" />
        </div>

        <dl className="mt-4 grid gap-x-8 gap-y-1.5 text-sm sm:grid-cols-2">
          {info
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <div key={k} className="flex gap-2 border-b border-dotted border-line pb-1">
                <dt className="w-32 shrink-0 text-muted">{k}</dt>
                <dd className="font-medium">{v}</dd>
              </div>
            ))}
        </dl>

        <div className="mt-5 overflow-x-auto">
          <table className="tbl tbl-bordered text-sm max-sm:[&_td]:px-1.5 max-sm:[&_th]:px-1.5">
            <thead>
              <tr>
                <th>বিষয়</th>
                <th className="text-center">পূর্ণমান</th>
                <th className="text-center">
                  প্রাপ্ত<span className="max-sm:hidden"> নম্বর</span>
                </th>
                <th className="text-center">গ্রেড</th>
                <th className="text-center">
                  <span className="max-sm:hidden">গ্রেড পয়েন্ট</span>
                  <span className="sm:hidden">জিপি</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {r.subjects.map((sub, i) => (
                <tr key={`${sub.name}-${i}`}>
                  <td>
                    {sub.name}
                    {sub.optional && <span className="ml-1 text-xs text-muted">(৪র্থ বিষয়)</span>}
                  </td>
                  <td className="text-center">{bnDigits(sub.fullMarks)}</td>
                  <td className={`text-center ${sub.grade === "F" ? "font-semibold text-accent-600" : ""}`}>{fmt(sub.marks)}</td>
                  <td className="text-center font-medium">{sub.grade}</td>
                  <td className="text-center">{bnDigits(sub.point.toFixed(2))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 text-center sm:grid-cols-5">
          {[
            ["মোট নম্বর", `${bnDigits(r.total)} / ${bnDigits(r.fullTotal)}`],
            ["জিপিএ", bnDigits(r.gpa.toFixed(2))],
            ["গ্রেড", r.grade],
            ["ফলাফল", r.failed ? "অকৃতকার্য" : "উত্তীর্ণ"],
            ["মেধাস্থান", r.failed ? "—" : `${bnDigits(r.position)} / ${bnDigits(r.outOf)}`],
          ].map(([k, v]) => (
            <div key={k} className={`rounded border p-3 max-sm:last:col-span-2 ${k === "ফলাফল" ? (r.failed ? "border-accent-500 bg-[#fdecea]" : "border-brand-400 bg-brand-50") : "border-line"}`}>
              <p className="text-xs text-muted">{k}</p>
              <p className="text-lg font-bold text-brand-950">{v}</p>
            </div>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap items-end justify-between gap-4 text-xs text-muted">
          <table className="tbl tbl-bordered text-[11px] max-sm:table-fixed sm:!w-auto max-sm:[&_td]:px-0.5 max-sm:[&_th]:px-1">
            <tbody>
              <tr>
                <th>নম্বর</th>
                {GRADE_SCALE.map((g) => (
                  <td key={g.grade} className="text-center">
                    {bnDigits(g.min)}+
                  </td>
                ))}
              </tr>
              <tr>
                <th>গ্রেড</th>
                {GRADE_SCALE.map((g) => (
                  <td key={g.grade} className="text-center">
                    {g.grade}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
          <p className="max-w-xs text-right">
            ওয়েবসাইট থেকে দেখা ফলাফল ({bnDateLong(todayISO())})। মূল মার্কশিট বিদ্যালয় থেকে সংগ্রহ করুন।
          </p>
        </div>
      </section>
      <div className="no-print mt-4 flex flex-wrap gap-2">
        <PrintButton />
        <Link href="/result" className="btn btn-secondary no-underline">
          অন্য ফলাফল দেখুন
        </Link>
      </div>
    </>
  );
}
