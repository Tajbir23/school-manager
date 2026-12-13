import { computeResult, rankResults, type StudentResult } from "./grading";
import type { Marks, Student, Subject } from "./types";

type StudentLike = Pick<Student, "id" | "classId" | "status" | "session"> & { deleted?: 0 | 1 };
type MarksLike = Pick<Marks, "studentId" | "classId" | "marks"> & { deleted?: 0 | 1 };
type SubjectLike = Pick<Subject, "id" | "fullMarks" | "passMarks" | "optional">;

export interface ExamResultRow<S> {
  student: S;
  result: StudentResult;
  /** Merit position in the whole class (all sections). */
  position: number;
}

/**
 * Results of one class in one exam, ranked.
 * Counted: everyone who has marks for this exam and class (even if promoted since), plus active
 * students now in the class for the exam's year who have no marks yet (shown as absent).
 */
export function buildExamResults<S extends StudentLike>(input: { examYear: number; classId: string; students: readonly S[]; marks: readonly MarksLike[]; subjects: readonly SubjectLike[] }): ExamResultRow<S>[] {
  const { examYear, classId, students, subjects } = input;
  const byStudent = new Map(input.marks.filter((m) => !m.deleted && m.classId === classId).map((m) => [m.studentId, m]));
  const pool = students.filter((s) => !s.deleted && (byStudent.has(s.id) || (s.classId === classId && s.status === "active" && (!s.session || !examYear || s.session === examYear))));
  const results = pool.map((student) => ({ student, result: computeResult(subjects as SubjectLike[], byStudent.get(student.id)?.marks ?? {}) }));
  return rankResults(results, (r) => r.result).map((r) => ({ ...r.item, position: r.position }));
}
