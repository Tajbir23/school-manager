import { monthRange, thisMonth } from "./bn";
import type { FeeHead, Payment, Student } from "./types";

/** Fee amount of a head for a class (before student discount). */
export function headAmount(head: Pick<FeeHead, "defaultAmount" | "classAmounts">, classId: string): number {
  const v = head.classAmounts?.[classId];
  return typeof v === "number" && Number.isFinite(v) ? v : head.defaultAmount || 0;
}

/** Monthly amount after the student's discount percentage. */
export function monthlyAmountFor(head: Pick<FeeHead, "defaultAmount" | "classAmounts">, student: Pick<Student, "classId" | "feeDiscountPct">): number {
  const base = headAmount(head, student.classId);
  const pct = Math.min(100, Math.max(0, student.feeDiscountPct || 0));
  return Math.round(base * (100 - pct)) / 100;
}

/** Set of "headId|YYYY-MM" already paid by a student. */
export function paidMonthKeys(payments: Pick<Payment, "items" | "deleted">[]): Set<string> {
  const keys = new Set<string>();
  for (const p of payments) {
    if (p.deleted) continue;
    for (const item of p.items) if (item.month) keys.add(`${item.headId}|${item.month}`);
  }
  return keys;
}

export interface DueMonth {
  headId: string;
  headName: string;
  month: string;
  amount: number;
}

/**
 * Unpaid months for the given academic year, from January (or the admission month,
 * when admitted that year) to the current month (or December for past years).
 */
export function dueMonths(
  student: Pick<Student, "classId" | "feeDiscountPct" | "admissionDate" | "status">,
  heads: FeeHead[],
  payments: Pick<Payment, "items" | "deleted">[],
  year: number,
  now = new Date(),
): DueMonth[] {
  const current = thisMonth(now);
  const currentYear = Number(current.slice(0, 4));
  if (year > currentYear) return [];
  let from = `${year}-01`;
  const admitted = student.admissionDate?.slice(0, 7);
  if (admitted && /^\d{4}-\d{2}$/.test(admitted) && admitted > from) from = admitted;
  const to = year < currentYear ? `${year}-12` : current;
  if (from > to) return [];
  const months = monthRange(from, to);
  const paid = paidMonthKeys(payments);
  const out: DueMonth[] = [];
  for (const head of heads) {
    if (head.deleted || !head.monthly) continue;
    const amount = monthlyAmountFor(head, student);
    if (amount <= 0) continue;
    for (const month of months) {
      if (!paid.has(`${head.id}|${month}`)) out.push({ headId: head.id, headName: head.name, month, amount });
    }
  }
  return out;
}

/** Receipt number: R-YYMMDD-XXXX (random part avoids clashes between offline devices). */
export function newReceiptNo(date = new Date()): string {
  const y = String(date.getFullYear()).slice(2);
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(4);
  globalThis.crypto.getRandomValues(bytes);
  const rand = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
  return `R-${y}${m}${d}-${rand}`;
}
