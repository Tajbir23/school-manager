import { describe, expect, it } from "vitest";
import { buildExamResults } from "@/lib/results";
import { siteContent, safeHttpUrl } from "@/lib/site";

const subjects = [
  { id: "bn", fullMarks: 100, passMarks: 33, optional: false },
  { id: "en", fullMarks: 100, passMarks: 33, optional: false },
];
const st = (id: string, extra: Partial<{ classId: string; status: "active" | "inactive"; session: number; deleted: 0 | 1 }> = {}) => ({ id, classId: "c6", status: "active" as const, session: 2026, ...extra });

describe("exam results", () => {
  it("ranks the class and counts missing marks as absent", () => {
    const rows = buildExamResults({
      examYear: 2026,
      classId: "c6",
      students: [st("a"), st("b"), st("c"), st("old", { status: "inactive" })],
      marks: [
        { studentId: "a", classId: "c6", marks: { bn: 70, en: 75 } },
        { studentId: "b", classId: "c6", marks: { bn: 90, en: 85 } },
      ],
      subjects,
    });
    const by = Object.fromEntries(rows.map((r) => [r.student.id, r]));
    expect(by.b.position).toBe(1);
    expect(by.a.position).toBe(2);
    expect(by.c.result.failed).toBe(true); // no marks = absent
    expect(by.old).toBeUndefined(); // inactive and no marks
  });

  it("keeps students promoted after the exam and leaves out next year's class", () => {
    const rows = buildExamResults({
      examYear: 2025,
      classId: "c6",
      students: [st("promoted", { classId: "c7", session: 2026 }), st("newcomer", { session: 2026 })],
      marks: [{ studentId: "promoted", classId: "c6", marks: { bn: 50, en: 60 } }],
      subjects,
    });
    expect(rows.map((r) => r.student.id)).toEqual(["promoted"]);
    expect(rows[0].result.failed).toBe(false);
  });

  it("ignores deleted marks and students", () => {
    const rows = buildExamResults({
      examYear: 2026,
      classId: "c6",
      students: [st("a"), st("gone", { deleted: 1 })],
      marks: [
        { studentId: "a", classId: "c6", marks: { bn: 80, en: 80 }, deleted: 1 },
        { studentId: "gone", classId: "c6", marks: { bn: 80, en: 80 } },
      ],
      subjects,
    });
    expect(rows.map((r) => r.student.id)).toEqual(["a"]);
    expect(rows[0].result.failed).toBe(true);
  });
});

describe("website content", () => {
  it("fills defaults and drops unsafe values", () => {
    const c = siteContent({ site: { about: "পরিচিতি", mapUrl: "javascript:alert(1)", headPhoto: "http://evil/x.png", showTeachers: false, sections: [{ id: "x", title: "ইতিহাস", body: "..." }, { id: "y", title: " ", body: "" }, null as never] } });
    expect(c.about).toBe("পরিচিতি");
    expect(c.mapUrl).toBe("");
    expect(c.headPhoto).toBe("");
    expect(c.showTeachers).toBe(false);
    expect(c.showResults).toBe(true);
    expect(c.sections).toEqual([{ id: "x", title: "ইতিহাস", body: "..." }]);
    expect(siteContent(null).showNotices).toBe(true);
    expect(safeHttpUrl("https://maps.app.goo.gl/abc")).toBe("https://maps.app.goo.gl/abc");
    expect(safeHttpUrl("data:text/html,x")).toBe("");
  });
});
