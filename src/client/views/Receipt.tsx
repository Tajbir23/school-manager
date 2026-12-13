"use client";

import { bnDate, bnDigits, bnMonth, taka, takaInWords } from "@/lib/bn";
import type { ClassRoom, Payment, School, Student } from "@/lib/types";
import { useApp } from "../context";
import { useClassMap, useRecord } from "../hooks";
import { PrintButton, PrintHeader, SignatureLine } from "../print";
import { href, useRoute } from "../router";
import { Empty, Loading, PageHeader } from "../ui";
import { METHOD_OPTIONS } from "./Staff";

export default function Receipt() {
  const { school } = useApp();
  const { query } = useRoute();
  const payment = useRecord("payments", query.get("id"));
  const student = useRecord("students", payment?.studentId);
  const classMap = useClassMap();

  if (payment === undefined || (payment && student === undefined)) return <Loading />;
  if (!payment) return <Empty title="রসিদ পাওয়া যায়নি (হয়তো বাতিল করা হয়েছে)" />;

  return (
    <div>
      <PageHeader
        title={`রসিদ ${payment.receiptNo}`}
        subtitle={query.get("new") ? "আদায় সফল হয়েছে — রসিদ প্রিন্ট করুন" : undefined}
        actions={
          <>
            <a href={href("/fees", { student: payment.studentId })} className="btn btn-secondary no-underline">
              আরও আদায়
            </a>
            <a href={href("/fees")} className="btn btn-secondary no-underline">
              নতুন শিক্ষার্থী
            </a>
            <PrintButton label="রসিদ প্রিন্ট" name={`Receipt ${payment.receiptNo}`} />
          </>
        }
      />
      <div className="mx-auto max-w-3xl space-y-0 print:max-w-none">
        <ReceiptCopy label="শিক্ষার্থী কপি" payment={payment} student={student ?? null} cls={classMap.get(payment.classId)} school={school} />
        <div className="my-4 border-t-2 border-dashed border-[#999] text-center text-[10px] text-muted print:my-3">✂ — — — এখান থেকে কাটুন — — —</div>
        <ReceiptCopy label="অফিস কপি" payment={payment} student={student ?? null} cls={classMap.get(payment.classId)} school={school} />
      </div>
    </div>
  );
}

function ReceiptCopy({ label, payment, student, cls, school }: { label: string; payment: Payment; student: Student | null; cls: ClassRoom | undefined; school: School | null }) {
  const method = METHOD_OPTIONS.find((m) => m.value === payment.method)?.label ?? payment.method;
  return (
    <div className="card avoid-break relative bg-white p-5 print:rounded-none print:border-[#444] print:p-4 print:shadow-none">
      <span className="absolute right-3 top-3 rounded border border-brand-800 px-2 text-xs font-semibold text-brand-800">{label}</span>
      <PrintHeader school={school} compact title="মানি রসিদ" />
      <div className="mb-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
        <p>
          রসিদ নং: <b>{payment.receiptNo}</b>
        </p>
        <p className="text-right">
          তারিখ: <b>{bnDate(payment.date)}</b>
        </p>
        <p>
          নাম: <b>{student?.name ?? "—"}</b>
        </p>
        <p className="text-right">আইডি: {student?.studentId ?? "—"}</p>
        <p>
          শ্রেণি: {cls?.name ?? "—"}
          {student?.section ? ` (${student.section})` : ""}
        </p>
        <p className="text-right">রোল: {student?.roll ? bnDigits(student.roll) : "—"}</p>
      </div>
      <table className="tbl tbl-bordered">
        <thead>
          <tr>
            <th className="w-12 text-center">ক্রম</th>
            <th>বিবরণ</th>
            <th className="w-36 text-right">টাকা</th>
          </tr>
        </thead>
        <tbody>
          {payment.items.map((i, idx) => (
            <tr key={`${i.headId}-${i.month}-${idx}`}>
              <td className="text-center">{bnDigits(idx + 1)}</td>
              <td>
                {i.headName}
                {i.month && ` — ${bnMonth(i.month)}`}
              </td>
              <td className="text-right">{taka(i.amount)}</td>
            </tr>
          ))}
          {payment.discount > 0 && (
            <>
              <tr>
                <td colSpan={2} className="text-right">
                  উপমোট
                </td>
                <td className="text-right">{taka(payment.subtotal)}</td>
              </tr>
              <tr>
                <td colSpan={2} className="text-right">
                  ছাড়
                </td>
                <td className="text-right">- {taka(payment.discount)}</td>
              </tr>
            </>
          )}
          <tr>
            <td colSpan={2} className="text-right font-bold">
              সর্বমোট
            </td>
            <td className="text-right font-bold">{taka(payment.total)}</td>
          </tr>
        </tbody>
      </table>
      <p className="mt-2 text-sm">
        কথায়: <b>{takaInWords(payment.total)}</b>
      </p>
      <p className="text-xs text-muted">
        পরিশোধের মাধ্যম: {method}
        {payment.note && ` · ${payment.note}`} · গ্রহণকারী: {payment.collectedBy}
      </p>
      {school?.receiptNote && <p className="mt-1 text-xs">{school.receiptNote}</p>}
      <div className="grid grid-cols-2">
        <SignatureLine label="অভিভাবকের স্বাক্ষর" />
        <SignatureLine label="আদায়কারীর স্বাক্ষর" />
      </div>
    </div>
  );
}
