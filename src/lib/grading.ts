import type { Subject } from "./types";

export interface GradeRow {
  min: number;
  grade: string;
  point: number;
}

/** Bangladesh secondary/primary uniform grading system. */
export const GRADE_SCALE: GradeRow[] = [
  { min: 80, grade: "A+", point: 5 },
  { min: 70, grade: "A", point: 4 },
  { min: 60, grade: "A-", point: 3.5 },
  { min: 50, grade: "B", point: 3 },
  { min: 40, grade: "C", point: 2 },
  { min: 33, grade: "D", point: 1 },
  { min: 0, grade: "F", point: 0 },
];

export interface SubjectGrade {
  grade: string;
  point: number;
  pass: boolean;
}

/**
 * Grade for one subject.
 * - marks below passMarks (or null = absent) -> F
 * - otherwise by percentage of full marks, never lower than D once passed.
 */
export function gradeFor(marks: number | null | undefined, fullMarks: number, passMarks?: number): SubjectGrade {
  if (marks == null || !Number.isFinite(marks) || !(fullMarks > 0)) return { grade: "F", point: 0, pass: false };
  const pass = passMarks != null && passMarks > 0 ? marks >= passMarks : (marks / fullMarks) * 100 >= 33;
  if (!pass) return { grade: "F", point: 0, pass: false };
  const pct = (marks / fullMarks) * 100;
  const row = GRADE_SCALE.find((r) => pct >= r.min && r.point > 0) ?? GRADE_SCALE[GRADE_SCALE.length - 2];
  return { grade: row.grade, point: row.point, pass: true };
}

/** Letter grade for a GPA value. */
export function gradeForGpa(gpa: number): string {
  if (gpa >= 5) return "A+";
  if (gpa >= 4) return "A";
  if (gpa >= 3.5) return "A-";
  if (gpa >= 3) return "B";
  if (gpa >= 2) return "C";
  if (gpa >= 1) return "D";
  return "F";
}

export interface SubjectResult extends SubjectGrade {
  subjectId: string;
  marks: number | null;
  fullMarks: number;
  optional: boolean;
}

export interface StudentResult {
  subjects: SubjectResult[];
  total: number;
  fullTotal: number;
  gpa: number;
  grade: string;
  failed: boolean;
  failedCount: number;
}

/** Truncate (not round) to 2 decimals, as boards publish GPA. */
function trunc2(n: number): number {
  return Math.floor(n * 100 + 1e-9) / 100;
}

export function computeResult(subjects: Pick<Subject, "id" | "fullMarks" | "passMarks" | "optional">[], marks: Record<string, number | null | undefined>): StudentResult {
  const rows: SubjectResult[] = subjects.map((s) => {
    const m = marks[s.id];
    const value = m == null || !Number.isFinite(m) ? null : m;
    return { subjectId: s.id, marks: value, fullMarks: s.fullMarks, optional: !!s.optional, ...gradeFor(value, s.fullMarks, s.passMarks) };
  });
  const total = rows.reduce((sum, r) => sum + (r.marks ?? 0), 0);
  const fullTotal = rows.reduce((sum, r) => sum + (r.fullMarks || 0), 0);
  const compulsory = rows.filter((r) => !r.optional);
  const failedCount = compulsory.filter((r) => !r.pass).length;
  const failed = compulsory.length === 0 || failedCount > 0;
  let gpa = 0;
  if (!failed) {
    let points = compulsory.reduce((sum, r) => sum + r.point, 0);
    for (const r of rows) if (r.optional && r.point > 2) points += r.point - 2;
    gpa = Math.min(5, trunc2(points / compulsory.length));
  }
  return { subjects: rows, total, fullTotal, gpa, grade: failed ? "F" : gradeForGpa(gpa), failed, failedCount };
}

export interface Ranked<T> {
  item: T;
  position: number;
}

/** Merit position: passed first, then GPA, then total marks. Equal results share a position. */
export function rankResults<T>(items: T[], get: (item: T) => StudentResult): Ranked<T>[] {
  const sorted = [...items].sort((a, b) => {
    const ra = get(a);
    const rb = get(b);
    if (ra.failed !== rb.failed) return ra.failed ? 1 : -1;
    if (rb.gpa !== ra.gpa) return rb.gpa - ra.gpa;
    if (rb.total !== ra.total) return rb.total - ra.total;
    return ra.failedCount - rb.failedCount;
  });
  const out: Ranked<T>[] = [];
  sorted.forEach((item, i) => {
    const r = get(item);
    const prev = out[i - 1];
    if (prev) {
      const pr = get(prev.item);
      if (pr.failed === r.failed && pr.gpa === r.gpa && pr.total === r.total && pr.failedCount === r.failedCount) {
        out.push({ item, position: prev.position });
        return;
      }
    }
    out.push({ item, position: i + 1 });
  });
  return out;
}
