import { describe, expect, it } from "vitest";
import { computeResult, gradeFor, gradeForGpa, rankResults } from "@/lib/grading";

const sub = (id: string, extra: Partial<{ fullMarks: number; passMarks: number; optional: boolean }> = {}) => ({ id, fullMarks: 100, passMarks: 33, optional: false, ...extra });

describe("Bangladesh grading", () => {
  it("grades a subject by percentage", () => {
    expect(gradeFor(80, 100, 33)).toMatchObject({ grade: "A+", point: 5 });
    expect(gradeFor(79.5, 100, 33)).toMatchObject({ grade: "A", point: 4 });
    expect(gradeFor(60, 100, 33)).toMatchObject({ grade: "A-", point: 3.5 });
    expect(gradeFor(33, 100, 33)).toMatchObject({ grade: "D", point: 1, pass: true });
    expect(gradeFor(32, 100, 33)).toMatchObject({ grade: "F", pass: false });
    expect(gradeFor(null, 100, 33)).toMatchObject({ grade: "F", pass: false });
    expect(gradeFor(40, 50, 17)).toMatchObject({ grade: "A+" });
    // custom pass mark below 33% still passes with D
    expect(gradeFor(30, 100, 25)).toMatchObject({ grade: "D", pass: true });
    // custom pass mark above 33%
    expect(gradeFor(38, 100, 40)).toMatchObject({ grade: "F", pass: false });
  });

  it("computes GPA and fails when any compulsory subject fails", () => {
    const subjects = [sub("a"), sub("b"), sub("c")];
    const pass = computeResult(subjects, { a: 85, b: 72, c: 65 });
    expect(pass.failed).toBe(false);
    expect(pass.gpa).toBe(4.16); // (5+4+3.5)/3 = 4.1666 -> 4.16 (truncated)
    expect(pass.grade).toBe("A");
    expect(pass.total).toBe(222);
    const fail = computeResult(subjects, { a: 85, b: 20, c: 65 });
    expect(fail.failed).toBe(true);
    expect(fail.gpa).toBe(0);
    expect(fail.grade).toBe("F");
    expect(fail.failedCount).toBe(1);
    const absent = computeResult(subjects, { a: 85, c: 65 });
    expect(absent.failed).toBe(true);
  });

  it("adds only the part above 2 for the optional subject and caps at 5", () => {
    const subjects = [sub("a"), sub("b"), sub("opt", { optional: true })];
    expect(computeResult(subjects, { a: 70, b: 70, opt: 85 }).gpa).toBe(5); // (4+4+3)/2 = 5.5 -> 5
    expect(computeResult(subjects, { a: 60, b: 60, opt: 45 }).gpa).toBe(3.5); // C=2 adds nothing
    expect(computeResult(subjects, { a: 60, b: 60, opt: 10 }).failed).toBe(false); // optional F does not fail
  });

  it("maps GPA to a letter grade", () => {
    expect(gradeForGpa(5)).toBe("A+");
    expect(gradeForGpa(4.99)).toBe("A");
    expect(gradeForGpa(3.5)).toBe("A-");
    expect(gradeForGpa(1)).toBe("D");
    expect(gradeForGpa(0.5)).toBe("F");
  });

  it("ranks passed students first and shares positions on ties", () => {
    const subjects = [sub("a")];
    const items = [
      { n: "fail", m: 10 },
      { n: "top", m: 95 },
      { n: "tie1", m: 75 },
      { n: "tie2", m: 75 },
      { n: "low", m: 50 },
    ].map((x) => ({ ...x, r: computeResult(subjects, { a: x.m }) }));
    const ranked = rankResults(items, (x) => x.r);
    expect(ranked.map((r) => [r.item.n, r.position])).toEqual([
      ["top", 1],
      ["tie1", 2],
      ["tie2", 2],
      ["low", 4],
      ["fail", 5],
    ]);
  });
});
