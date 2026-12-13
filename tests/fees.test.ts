import { describe, expect, it } from "vitest";
import { dueMonths, headAmount, monthlyAmountFor, newReceiptNo } from "@/lib/fees";
import type { FeeHead } from "@/lib/types";

const head = (over: Partial<FeeHead> = {}): FeeHead => ({ id: "tuition", name: "মাসিক বেতন", monthly: true, defaultAmount: 500, classAmounts: { c6: 800 }, order: 1, updatedAt: 1, deleted: 0, dirty: 0, ...over });
const student = { classId: "c6", feeDiscountPct: 0, admissionDate: "2025-01-10", status: "active" as const };

describe("fees", () => {
  it("uses class specific amounts and student discount", () => {
    expect(headAmount(head(), "c6")).toBe(800);
    expect(headAmount(head(), "c1")).toBe(500);
    expect(monthlyAmountFor(head(), { classId: "c6", feeDiscountPct: 50 })).toBe(400);
    expect(monthlyAmountFor(head(), { classId: "c6", feeDiscountPct: 100 })).toBe(0);
    expect(monthlyAmountFor(head(), { classId: "c6", feeDiscountPct: 150 })).toBe(0);
  });

  it("lists unpaid months up to the current month", () => {
    const now = new Date(2026, 3, 15); // April 2026
    const payments = [{ deleted: 0 as const, items: [{ headId: "tuition", headName: "", month: "2026-01", amount: 800 }] }];
    const due = dueMonths(student, [head()], payments, 2026, now);
    expect(due.map((d) => d.month)).toEqual(["2026-02", "2026-03", "2026-04"]);
    expect(due.reduce((a, d) => a + d.amount, 0)).toBe(2400);
  });

  it("starts from the admission month when admitted this year", () => {
    const now = new Date(2026, 5, 1); // June 2026
    const due = dueMonths({ ...student, admissionDate: "2026-04-20" }, [head()], [], 2026, now);
    expect(due.map((d) => d.month)).toEqual(["2026-04", "2026-05", "2026-06"]);
  });

  it("covers the whole past year, ignores deleted payments, future years and one-time heads", () => {
    const now = new Date(2026, 1, 1);
    const deletedPayment = [{ deleted: 1 as const, items: [{ headId: "tuition", headName: "", month: "2025-05", amount: 800 }] }];
    expect(dueMonths(student, [head()], deletedPayment, 2025, now)).toHaveLength(12);
    expect(dueMonths(student, [head()], [], 2027, now)).toEqual([]);
    expect(dueMonths(student, [head({ monthly: false })], [], 2026, now)).toEqual([]);
    expect(dueMonths({ ...student, feeDiscountPct: 100 }, [head()], [], 2026, now)).toEqual([]);
  });

  it("creates readable receipt numbers", () => {
    const no = newReceiptNo(new Date(2026, 2, 9));
    expect(no).toMatch(/^R-260309-[A-Z2-9]{4}$/);
    expect(newReceiptNo()).not.toBe(newReceiptNo());
  });
});
