import { beforeAll, describe, expect, it } from "vitest";
import { registerAccount } from "@/server/auth";
import { decodeImage, loadImage, loadNotices, loadPost, loadPosts, loadPublicSite, loadTeachers, lookupResult, publicAccountId } from "@/server/public";
import { migrate } from "@/server/schema";
import { pushChanges } from "@/server/sync";
import type { SyncChange } from "@/lib/types";
import { pgliteDatabase } from "./helpers";

process.env.AUTH_SECRET = "test-secret-that-is-long-enough-123";
const db = pgliteDatabase();
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
let acc = "";
let other = "";

const rec = (tbl: string, id: string, data: Record<string, unknown>, deleted = false): SyncChange => ({ tbl, id, updatedAt: 1_700_000_000_000, deleted, data });

beforeAll(async () => {
  await migrate(db);
  acc = (await registerAccount(db, { email: "office@school.bd", password: "secret-pass", schoolName: "আদর্শ" })).id;
  other = (await registerAccount(db, { email: "other@school.bd", password: "secret-pass", schoolName: "অন্য" })).id;
  await pushChanges(db, acc, [
    rec("school", "school", { name: "আদর্শ উচ্চ বিদ্যালয়", eiin: "123456", phone: "017", logo: PNG, headName: "রহিম", headTitle: "প্রধান শিক্ষক", site: { about: "পরিচিতি", headPhoto: PNG, showTeachers: true } }),
    rec("classes", "c6", { name: "ষষ্ঠ শ্রেণি", order: 16, sections: ["ক"] }),
    rec("classes", "c7", { name: "সপ্তম শ্রেণি", order: 17, sections: ["ক"] }),
    rec("subjects", "c6-bn", { classId: "c6", name: "বাংলা", fullMarks: 100, passMarks: 33, optional: false, order: 1 }),
    rec("subjects", "c6-en", { classId: "c6", name: "ইংরেজি", fullMarks: 100, passMarks: 33, optional: false, order: 2 }),
    rec("students", "s1", { name: "করিম", studentId: "2026001", classId: "c6", section: "ক", roll: 1, status: "active", session: 2026, fatherName: "বাবা", guardianPhone: "01999" }),
    rec("students", "s2", { name: "সুমি", studentId: "2026002", classId: "c6", section: "ক", roll: 2, status: "active", session: 2026 }),
    rec("students", "s3", { name: "পুরনো", studentId: "2025009", classId: "c7", section: "ক", roll: 5, status: "active", session: 2026 }),
    rec("exams", "e1", { name: "বার্ষিক পরীক্ষা", year: 2026, classIds: ["c6"], published: true, startDate: "2026-11-01" }),
    rec("exams", "e2", { name: "অর্ধবার্ষিক পরীক্ষা", year: 2026, classIds: ["c6"], published: false }),
    rec("exams", "e0", { name: "বার্ষিক পরীক্ষা", year: 2025, classIds: ["c6"], published: true }),
    rec("marks", "m1", { examId: "e1", studentId: "s1", classId: "c6", marks: { "c6-bn": 85, "c6-en": 72 } }),
    rec("marks", "m2", { examId: "e1", studentId: "s2", classId: "c6", marks: { "c6-bn": 90, "c6-en": 95 } }),
    rec("marks", "m3", { examId: "e2", studentId: "s1", classId: "c6", marks: { "c6-bn": 10, "c6-en": 10 } }),
    rec("marks", "m0", { examId: "e0", studentId: "s3", classId: "c6", marks: { "c6-bn": 60, "c6-en": 60 } }),
    rec("notices", "n1", { title: "ভর্তি বিজ্ঞপ্তি", body: "বিস্তারিত", date: "2026-12-01", pinned: false, public: true }),
    rec("notices", "n2", { title: "জরুরি সভা", body: "", date: "2026-11-01", pinned: true, public: true }),
    rec("notices", "n3", { title: "শিক্ষকদের অভ্যন্তরীণ", body: "", date: "2026-12-05", pinned: false }),
    rec("notices", "n4", { title: "মুছে ফেলা", body: "", date: "2026-12-06", public: true }, true),
    rec("staff", "t1", { name: "জামাল", designation: "সহকারী শিক্ষক", kind: "teacher", status: "active", phone: "01811", salary: 20000, nid: "123", photo: PNG, subject: "গণিত" }),
    rec("staff", "t2", { name: "আমিনা", designation: "প্রধান শিক্ষক", kind: "teacher", status: "active", phone: "01822" }),
    rec("staff", "t3", { name: "দারোয়ান", designation: "নৈশ প্রহরী", kind: "staff", status: "active", photo: PNG }),
    rec("staff", "t4", { name: "অবসর", designation: "সহকারী শিক্ষক", kind: "teacher", status: "inactive" }),
    rec("posts", "p1", { kind: "event", title: "বার্ষিক ক্রীড়া", summary: "", body: "মাঠে প্রতিযোগিতা হবে।\n\nসবাই আমন্ত্রিত।", date: "2026-12-01", eventDate: "2026-12-20", eventTime: "সকাল ৯টা", place: "স্কুল মাঠ", author: "", published: true, images: [{ id: "i1", caption: "দৌড়" }, { id: "i-missing", caption: "" }, { id: "i2", caption: "পুরস্কার" }] }),
    rec("posts", "p2", { kind: "blog", title: "খসড়া লেখা", summary: "", body: "এখনো প্রকাশ হয়নি", date: "2026-12-05", published: false, images: [{ id: "i3", caption: "" }] }),
    rec("posts", "p3", { kind: "program", title: "মুছে ফেলা কর্মসূচি", body: "x", date: "2026-12-06", published: true, images: [] }, true),
    rec("posts", "p4", { kind: "program", title: "বৃক্ষরোপণ", summary: "চারা রোপণ কর্মসূচি", body: "লম্বা লেখা", date: "2026-11-10", published: true, images: [] }),
    rec("postImages", "i1", { postId: "p1", data: PNG, thumb: PNG }),
    rec("postImages", "i2", { postId: "p1", data: PNG, thumb: "" }),
    rec("postImages", "i3", { postId: "p2", data: PNG, thumb: PNG }),
    rec("postImages", "i4", { postId: "p1", data: PNG, thumb: PNG }), // not in the post's list
  ]);
  await pushChanges(db, other, [
    rec("notices", "x1", { title: "অন্য স্কুলের নোটিশ", date: "2026-12-10", public: true }),
    rec("school", "school", { name: "অন্য স্কুল", site: { showPosts: false } }),
    rec("posts", "xp", { kind: "blog", title: "লুকানো", body: "x", date: "2026-12-01", published: true, images: [{ id: "xi", caption: "" }] }),
    rec("postImages", "xi", { postId: "xp", data: PNG, thumb: PNG }),
  ]);
});

describe("public website data", () => {
  it("picks the first account, or the one named by email", async () => {
    expect(await publicAccountId(db, "")).toBe(acc);
    expect(await publicAccountId(db, " OTHER@school.bd ")).toBe(other);
    expect(await publicAccountId(db, "nobody@x.bd")).toBeNull();
  });

  it("returns only public fields of the school", async () => {
    const site = await loadPublicSite(db, acc);
    expect(site).not.toBeNull();
    expect(site!.school.name).toBe("আদর্শ উচ্চ বিদ্যালয়");
    expect(site!.school.logoVersion).not.toBe("");
    expect(site!.school.headPhotoVersion).not.toBe("");
    expect(site!.site.headPhoto).toBe(""); // served from /media instead of inline
    expect(site!.stats).toEqual({ students: 3, teachers: 2, classes: 2 });
    expect(site!.exams.map((e) => e.id)).toEqual(["e1", "e0"]);
    expect(site!.classes.map((c) => c.id)).toEqual(["c6", "c7"]);
    expect(JSON.stringify(site)).not.toContain("01999");
    expect(await loadPublicSite(db, "missing-account")).toBeNull();
  });

  it("lists only public, undeleted notices of this school, pinned first", async () => {
    const notices = await loadNotices(db, acc);
    expect(notices.map((n) => n.id)).toEqual(["n2", "n1"]);
    expect(notices[0].pinned).toBe(true);
  });

  it("lists active teachers without private details, head first", async () => {
    const teachers = await loadTeachers(db, acc);
    expect(teachers.map((t) => t.id)).toEqual(["t2", "t1"]);
    expect(teachers[1].photoVersion).not.toBe("");
    const json = JSON.stringify(teachers);
    for (const secret of ["01811", "20000", "123\"", "nid", "salary", "phone"]) expect(json).not.toContain(secret);
  });

  it("serves only images the website shows", async () => {
    expect(decodeImage(await loadImage(db, acc, "school", "logo"))?.type).toBe("image/png");
    expect(await loadImage(db, acc, "school", "head")).toBe(PNG);
    expect(await loadImage(db, acc, "staff", "t1")).toBe(PNG);
    expect(await loadImage(db, acc, "staff", "t3")).toBeNull(); // not a teacher
    expect(await loadImage(db, acc, "students", "s1")).toBeNull();
    expect(decodeImage("data:text/html;base64,PHA+")).toBeNull();
  });

  it("finds a result only with matching class, roll and student ID", async () => {
    const ok = await lookupResult(db, acc, { examId: "e1", classId: "c6", roll: "১", studentId: " ২০২৬০০১ " });
    expect(ok.status).toBe("found");
    if (ok.status !== "found") return;
    expect(ok.result.student.name).toBe("করিম");
    expect(ok.result.subjects.map((s) => [s.name, s.marks, s.grade])).toEqual([
      ["বাংলা", 85, "A+"],
      ["ইংরেজি", 72, "A"],
    ]);
    expect(ok.result.gpa).toBe(4.5);
    expect(ok.result.position).toBe(2);
    expect(ok.result.outOf).toBe(2);
    expect(JSON.stringify(ok.result)).not.toContain("01999");

    expect((await lookupResult(db, acc, { examId: "e1", classId: "c6", roll: "2", studentId: "2026001" })).status).toBe("not-found");
    expect((await lookupResult(db, acc, { examId: "e1", classId: "c7", roll: "1", studentId: "2026001" })).status).toBe("not-found");
    expect((await lookupResult(db, acc, { examId: "e2", classId: "c6", roll: "1", studentId: "2026001" })).status).toBe("not-found"); // not published
    expect((await lookupResult(db, other, { examId: "e1", classId: "c6", roll: "1", studentId: "2026001" })).status).toBe("not-found");
    expect((await lookupResult(db, acc, { examId: "e1", classId: "c6", roll: "", studentId: "2026001" })).status).toBe("invalid");
  });

  it("finds a promoted student's old result by ID", async () => {
    const r = await lookupResult(db, acc, { examId: "e0", classId: "c6", roll: "9", studentId: "2025009" });
    expect(r.status).toBe("found");
    if (r.status === "found") {
      expect(r.result.student.roll).toBe(0);
      expect(r.result.outOf).toBe(1); // this year's class 6 did not sit last year's exam
    }
  });
});

describe("programmes, events and blog", () => {
  it("lists only published, undeleted posts with pictures that reached the server", async () => {
    const posts = await loadPosts(db, acc);
    expect(posts.map((p) => p.id)).toEqual(["p1", "p4"]);
    const [p1, p4] = posts;
    expect(p1.cover?.id).toBe("i1");
    expect(p1.imageCount).toBe(2); // i-missing has not arrived
    expect(p1.excerpt).toBe("মাঠে প্রতিযোগিতা হবে। সবাই আমন্ত্রিত।");
    expect(p1.place).toBe("স্কুল মাঠ");
    expect(p4.cover).toBeNull();
    expect(p4.excerpt).toBe("চারা রোপণ কর্মসূচি");
    expect((await loadPublicSite(db, acc))!.posts.map((p) => p.id)).toEqual(["p1", "p4"]);
  });

  it("shows one post with its pictures in order, never a draft", async () => {
    const p = await loadPost(db, acc, "p1");
    expect(p?.images.map((i) => [i.id, i.caption])).toEqual([
      ["i1", "দৌড়"],
      ["i2", "পুরস্কার"],
    ]);
    expect(p?.body).toContain("সবাই আমন্ত্রিত");
    expect(await loadPost(db, acc, "p2")).toBeNull();
    expect(await loadPost(db, acc, "p3")).toBeNull();
    expect(await loadPost(db, other, "p1")).toBeNull();
  });

  it("serves only pictures of published posts, and the small version when there is one", async () => {
    expect(await loadImage(db, acc, "post", "i1")).toBe(PNG);
    expect(await loadImage(db, acc, "post", "i1", "thumb")).toBe(PNG);
    expect(await loadImage(db, acc, "post", "i2", "thumb")).toBe(PNG); // falls back to the full picture
    expect(await loadImage(db, acc, "post", "i3")).toBeNull(); // draft
    expect(await loadImage(db, acc, "post", "i4")).toBeNull(); // not part of the post
    expect(await loadImage(db, other, "post", "xi")).toBeNull(); // posts hidden on that website
    expect(await loadPosts(db, other)).toHaveLength(1);
    expect((await loadPublicSite(db, other))!.posts).toEqual([]);
  });
});
