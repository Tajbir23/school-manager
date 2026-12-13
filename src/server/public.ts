import { enDigits, isISODate, parseNumber } from "@/lib/bn";
import { isPostKind, POST_LIMITS, postExcerpt } from "@/lib/posts";
import { buildExamResults } from "@/lib/results";
import { siteContent } from "@/lib/site";
import type { ClassRoom, Exam, Marks, Notice, Post, PostImage, PostKind, School, SiteContent, Staff, Student, Subject } from "@/lib/types";
import type { Queryable } from "./schema";

/*
 * Read-only data for the public school website, taken from the cloud backup of the school's
 * account. Only fields meant for the public leave this module: no phone numbers, fees,
 * salaries, guardians' details or student lists.
 */

type Stored<T> = Omit<T, "dirty" | "deleted"> & { id: string; updatedAt: number };

interface RecordRow {
  id: string;
  data: unknown;
  updated_at: string | number;
}

function toRecord<T>(r: RecordRow): Stored<T> {
  const data = (typeof r.data === "string" ? JSON.parse(r.data) : r.data) as T;
  return { ...data, id: r.id, updatedAt: Number(r.updated_at) };
}

async function records<T>(db: Queryable, accountId: string, tbl: string, where = "", params: unknown[] = []): Promise<Stored<T>[]> {
  const res = await db.query<RecordRow>(`SELECT id, data, updated_at FROM records WHERE account_id = $1 AND tbl = $2 AND NOT deleted ${where}`, [accountId, tbl, ...params]);
  return res.rows.map((r) => toRecord<T>(r));
}

const text = (v: unknown, max = 500) => (typeof v === "string" ? v.slice(0, max) : "");

/**
 * The account whose data the website shows: SCHOOL_ACCOUNT_EMAIL when set, otherwise the first
 * account created on this server (a school's own server has just one, see MAX_ACCOUNTS).
 */
export async function publicAccountId(db: Queryable, email = process.env.SCHOOL_ACCOUNT_EMAIL): Promise<string | null> {
  const wanted = email?.trim().toLowerCase();
  const res = wanted
    ? await db.query<{ id: string }>(`SELECT id FROM accounts WHERE email = $1`, [wanted])
    : await db.query<{ id: string }>(`SELECT id FROM accounts ORDER BY created_at, id LIMIT 1`);
  return res.rows[0]?.id ?? null;
}

export interface PublicSchool {
  name: string;
  nameEn: string;
  eiin: string;
  established: string;
  address: string;
  phone: string;
  email: string;
  headName: string;
  headTitle: string;
  /** Cache-busting version for /media URLs ("" when there is no uploaded logo). */
  logoVersion: string;
  headPhotoVersion: string;
}

export interface PublicNotice {
  id: string;
  title: string;
  body: string;
  date: string;
  pinned: boolean;
}

export interface PublicExam {
  id: string;
  name: string;
  year: number;
  classIds: string[];
}

export interface PublicClass {
  id: string;
  name: string;
}

export interface PublicSite {
  school: PublicSchool;
  site: SiteContent;
  stats: { students: number; teachers: number; classes: number };
  notices: PublicNotice[];
  /** The newest programmes, events and blog posts (empty when they are hidden). */
  posts: PublicPostCard[];
  exams: PublicExam[];
  classes: PublicClass[];
}

export async function loadSchool(db: Queryable, accountId: string): Promise<Stored<School> | null> {
  const [school] = await records<School>(db, accountId, "school", "AND id = $3", ["school"]);
  return school ?? null;
}

/** Everything the home page needs, or null before the school's first cloud backup. */
export async function loadPublicSite(db: Queryable, accountId: string, noticeLimit = 30): Promise<PublicSite | null> {
  const school = await loadSchool(db, accountId);
  if (!school) return null;
  const site = siteContent(school);
  const [counts, notices, exams, classes, posts] = await Promise.all([
    db.query<{ students: string | number; teachers: string | number; classes: string | number }>(
      `SELECT
         count(*) FILTER (WHERE tbl = 'students' AND data->>'status' = 'active') AS students,
         count(*) FILTER (WHERE tbl = 'staff' AND data->>'status' = 'active' AND data->>'kind' = 'teacher') AS teachers,
         count(*) FILTER (WHERE tbl = 'classes') AS classes
       FROM records WHERE account_id = $1 AND NOT deleted AND tbl IN ('students', 'staff', 'classes')`,
      [accountId],
    ),
    loadNotices(db, accountId, noticeLimit),
    records<Exam>(db, accountId, "exams", `AND data->>'published' = 'true'`),
    records<ClassRoom>(db, accountId, "classes"),
    site.showPosts ? loadPosts(db, accountId, 3) : Promise.resolve([]),
  ]);
  const c = counts.rows[0];
  const version = (dataUrl: unknown, updatedAt: number) => (typeof dataUrl === "string" && dataUrl.startsWith("data:image/") ? String(updatedAt) : "");
  return {
    school: {
      name: text(school.name, 200),
      nameEn: text(school.nameEn, 200),
      eiin: text(school.eiin, 40),
      established: text(school.established, 40),
      address: text(school.address),
      phone: text(school.phone, 100),
      email: text(school.email, 200),
      headName: text(school.headName, 200),
      headTitle: text(school.headTitle, 200),
      logoVersion: version(school.logo, school.updatedAt),
      headPhotoVersion: version(site.headPhoto, school.updatedAt),
    },
    site: { ...site, headPhoto: "" },
    stats: { students: Number(c?.students ?? 0), teachers: Number(c?.teachers ?? 0), classes: Number(c?.classes ?? 0) },
    notices,
    posts,
    exams: exams
      .slice()
      .sort((a, b) => (Number(b.year) || 0) - (Number(a.year) || 0) || text(b.startDate, 10).localeCompare(text(a.startDate, 10)))
      .map((e) => ({ id: e.id, name: text(e.name, 200), year: Number(e.year) || 0, classIds: Array.isArray(e.classIds) ? e.classIds.filter((x) => typeof x === "string") : [] })),
    classes: classes
      .slice()
      .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0))
      .map((cl) => ({ id: cl.id, name: text(cl.name, 100) })),
  };
}

export async function loadNotices(db: Queryable, accountId: string, limit = 100): Promise<PublicNotice[]> {
  const res = await db.query<RecordRow>(
    `SELECT id, data, updated_at FROM records
     WHERE account_id = $1 AND tbl = 'notices' AND NOT deleted AND data->>'public' = 'true'
     ORDER BY coalesce(data->>'pinned', 'false') = 'true' DESC, data->>'date' DESC NULLS LAST, updated_at DESC
     LIMIT $2`,
    [accountId, Math.max(1, Math.min(500, Math.trunc(limit)))],
  );
  return res.rows.map((r) => {
    const n = toRecord<Notice>(r);
    return { id: n.id, title: text(n.title, 300), body: text(n.body, 20_000), date: text(n.date, 10), pinned: n.pinned === true };
  });
}

export interface PublicTeacher {
  id: string;
  name: string;
  designation: string;
  subject: string;
  qualification: string;
  /** Cache-busting version for /media/staff/<id> ("" = no photo). */
  photoVersion: string;
}

/** Active teachers (never office staff, phone numbers, salaries or NID). */
export async function loadTeachers(db: Queryable, accountId: string): Promise<PublicTeacher[]> {
  const staff = await records<Staff>(db, accountId, "staff", `AND data->>'status' = 'active' AND data->>'kind' = 'teacher'`);
  // The head of the institution first, then by name.
  const isHead = (d: string) => /প্রধান|principal|head/i.test(d) && !/সহকারী|assistant/i.test(d);
  return staff
    .map((s) => ({
      id: s.id,
      name: text(s.name, 200),
      designation: text(s.designation, 200),
      subject: text(s.subject, 200),
      qualification: text(s.qualification, 300),
      photoVersion: typeof s.photo === "string" && s.photo.startsWith("data:image/") ? String(s.updatedAt) : "",
    }))
    .sort((a, b) => Number(isHead(b.designation)) - Number(isHead(a.designation)) || a.name.localeCompare(b.name, "bn"));
}

/* ------------------------------ Programmes, events and blog ------------------------------ */

export interface PublicPostImage {
  id: string;
  caption: string;
  /** Cache-busting version for /media/post/<id>. */
  version: string;
}

export interface PublicPostCard {
  id: string;
  kind: PostKind;
  title: string;
  excerpt: string;
  date: string;
  eventDate: string;
  eventTime: string;
  place: string;
  author: string;
  cover: PublicPostImage | null;
  imageCount: number;
}

export interface PublicPost extends PublicPostCard {
  summary: string;
  body: string;
  images: PublicPostImage[];
}

const postDate = (v: unknown) => (isISODate(v) ? v : "");

function postImageRefs(p: Stored<Post>): { id: string; caption: string }[] {
  if (!Array.isArray(p.images)) return [];
  return p.images
    .filter((x): x is { id: string; caption: string } => !!x && typeof x === "object" && typeof (x as { id?: unknown }).id === "string")
    .slice(0, POST_LIMITS.images)
    .map((x) => ({ id: x.id, caption: text(x.caption, POST_LIMITS.caption) }));
}

/** Versions of the pictures that reached the server and belong to the post (without loading the pictures). */
async function imageVersions(db: Queryable, accountId: string, ids: string[]): Promise<Map<string, { postId: string; version: string }>> {
  if (ids.length === 0) return new Map();
  const res = await db.query<{ id: string; post_id: string | null; updated_at: string | number }>(
    `SELECT id, data->>'postId' AS post_id, updated_at FROM records WHERE account_id = $1 AND tbl = 'postImages' AND NOT deleted AND id = ANY($2::text[])`,
    [accountId, ids],
  );
  return new Map(res.rows.map((r) => [r.id, { postId: r.post_id ?? "", version: String(r.updated_at) }]));
}

function toCard(p: Stored<Post>, images: PublicPostImage[]): PublicPostCard {
  const body = text(p.body, POST_LIMITS.body);
  return {
    id: p.id,
    kind: isPostKind(p.kind) ? p.kind : "blog",
    title: text(p.title, POST_LIMITS.title),
    excerpt: postExcerpt(text(p.summary, POST_LIMITS.summary), body),
    date: postDate(p.date),
    eventDate: postDate(p.eventDate),
    eventTime: text(p.eventTime, 100),
    place: text(p.place, 200),
    author: text(p.author, 200),
    cover: images[0] ?? null,
    imageCount: images.length,
  };
}

async function withImages(db: Queryable, accountId: string, posts: Stored<Post>[]): Promise<PublicPostImage[][]> {
  const refs = posts.map(postImageRefs);
  const versions = await imageVersions(db, accountId, [...new Set(refs.flat().map((r) => r.id))]);
  return refs.map((list, i) =>
    list.flatMap((r) => {
      const v = versions.get(r.id);
      return v && v.postId === posts[i].id ? [{ id: r.id, caption: r.caption, version: v.version }] : [];
    }),
  );
}

/** Published programmes, events and blog posts, newest first. */
export async function loadPosts(db: Queryable, accountId: string, limit = 500): Promise<PublicPostCard[]> {
  const res = await db.query<RecordRow>(
    `SELECT id, data, updated_at FROM records
     WHERE account_id = $1 AND tbl = 'posts' AND NOT deleted AND data->>'published' = 'true'
     ORDER BY data->>'date' DESC NULLS LAST, updated_at DESC
     LIMIT $2`,
    [accountId, Math.max(1, Math.min(1000, Math.trunc(limit)))],
  );
  const posts = res.rows.map((r) => toRecord<Post>(r)).filter((p) => text(p.title).trim());
  const images = await withImages(db, accountId, posts);
  return posts.map((p, i) => toCard(p, images[i]));
}

/** One published post with all its pictures, or null. */
export async function loadPost(db: Queryable, accountId: string, id: string): Promise<PublicPost | null> {
  if (!id || id.length > 120) return null;
  const [p] = await records<Post>(db, accountId, "posts", `AND id = $3 AND data->>'published' = 'true'`, [id]);
  if (!p || !text(p.title).trim()) return null;
  const [images] = await withImages(db, accountId, [p]);
  return { ...toCard(p, images), summary: text(p.summary, POST_LIMITS.summary), body: text(p.body, POST_LIMITS.body), images };
}

/** A picture of a published post ("thumb" = the small version). */
async function loadPostImage(db: Queryable, accountId: string, id: string, variant: "full" | "thumb"): Promise<string | null> {
  const [img] = await records<PostImage>(db, accountId, "postImages", "AND id = $3", [id]);
  if (!img || typeof img.postId !== "string") return null;
  const [post] = await records<Post>(db, accountId, "posts", `AND id = $3 AND data->>'published' = 'true'`, [img.postId]);
  if (!post || !postImageRefs(post).some((r) => r.id === id)) return null;
  return (variant === "thumb" && img.thumb) || img.data || null;
}

/** A stored image (data URL) that the website may show: the logo, the head's photo, a teacher's photo or a post's picture. */
export async function loadImage(db: Queryable, accountId: string, kind: string, id: string, variant: "full" | "thumb" = "full"): Promise<string | null> {
  if (kind === "school") {
    const school = await loadSchool(db, accountId);
    if (!school) return null;
    if (id === "logo") return school.logo || null;
    if (id === "head") return siteContent(school).headPhoto || null;
    return null;
  }
  if (kind === "staff") {
    const school = await loadSchool(db, accountId);
    if (!school || !siteContent(school).showTeachers) return null;
    const [s] = await records<Staff>(db, accountId, "staff", "AND id = $3", [id]);
    if (!s || s.status !== "active" || s.kind !== "teacher") return null;
    return s.photo || null;
  }
  if (kind === "post") {
    const school = await loadSchool(db, accountId);
    if (!school || !siteContent(school).showPosts) return null;
    return loadPostImage(db, accountId, id, variant);
  }
  return null;
}

/** Decodes a base64 image data URL; null for anything else. */
export function decodeImage(dataUrl: string | null): { type: string; bytes: Buffer } | null {
  const m = dataUrl ? /^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl) : null;
  if (!m) return null;
  const bytes = Buffer.from(m[2], "base64");
  return bytes.length ? { type: m[1], bytes } : null;
}

/* ------------------------------ Results ------------------------------ */

export interface ResultQuery {
  examId: string;
  classId: string;
  roll: string;
  studentId: string;
}

export interface PublicResult {
  exam: { name: string; year: number };
  className: string;
  student: { name: string; nameEn: string; fatherName: string; motherName: string; roll: number; section: string; studentId: string };
  subjects: { name: string; fullMarks: number; marks: number | null; grade: string; point: number; optional: boolean }[];
  total: number;
  fullTotal: number;
  gpa: number;
  grade: string;
  failed: boolean;
  position: number;
  outOf: number;
}

export type ResultLookup = { status: "found"; result: PublicResult } | { status: "not-found" } | { status: "invalid" };

const normId = (v: unknown) => enDigits(String(v ?? "")).trim().replace(/\s+/g, "").toLowerCase();

/** A student's result in a published exam, found by class, roll and student ID (both must match). */
export async function lookupResult(db: Queryable, accountId: string, q: ResultQuery): Promise<ResultLookup> {
  const roll = parseNumber(q.roll);
  const sid = normId(q.studentId);
  if (!q.examId || !q.classId || !(roll > 0) || !sid || q.examId.length > 120 || q.classId.length > 120 || sid.length > 60) return { status: "invalid" };

  const [exam] = await records<Exam>(db, accountId, "exams", "AND id = $3", [q.examId]);
  if (!exam || exam.published !== true || !Array.isArray(exam.classIds) || !exam.classIds.includes(q.classId)) return { status: "not-found" };

  const [[cls], marks, inClass, subjects] = await Promise.all([
    records<ClassRoom>(db, accountId, "classes", "AND id = $3", [q.classId]),
    records<Marks>(db, accountId, "marks", `AND data->>'examId' = $3 AND data->>'classId' = $4`, [q.examId, q.classId]),
    records<Student>(db, accountId, "students", `AND data->>'classId' = $3`, [q.classId]),
    records<Subject>(db, accountId, "subjects", `AND data->>'classId' = $3`, [q.classId]),
  ]);
  if (!cls) return { status: "not-found" };
  const known = new Set(inClass.map((s) => s.id));
  const movedIds = marks.map((m) => m.studentId).filter((id) => !known.has(id));
  const moved = movedIds.length ? await records<Student>(db, accountId, "students", "AND id = ANY($3::text[])", [movedIds]) : [];

  const ordered = subjects.slice().sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
  const rows = buildExamResults({ examYear: Number(exam.year) || 0, classId: q.classId, students: [...inClass, ...moved], marks, subjects: ordered });
  // Students promoted since the exam have a new roll, so their ID alone identifies them.
  const row = rows.find((r) => normId(r.student.studentId) === sid && (r.student.classId !== q.classId || Number(r.student.roll) === roll));
  if (!row) return { status: "not-found" };

  const s = row.student;
  return {
    status: "found",
    result: {
      exam: { name: text(exam.name, 200), year: Number(exam.year) || 0 },
      className: text(cls.name, 100),
      student: {
        name: text(s.name, 200),
        nameEn: text(s.nameEn, 200),
        fatherName: text(s.fatherName, 200),
        motherName: text(s.motherName, 200),
        // 0 = promoted since the exam (the old roll is not stored).
        roll: s.classId === q.classId ? Number(s.roll) || 0 : 0,
        section: s.classId === q.classId ? text(s.section, 40) : "",
        studentId: text(s.studentId, 60),
      },
      subjects: row.result.subjects.map((r, i) => ({ name: text(ordered[i]?.name, 200), fullMarks: r.fullMarks, marks: r.marks, grade: r.grade, point: r.point, optional: r.optional })),
      total: row.result.total,
      fullTotal: row.result.fullTotal,
      gpa: row.result.gpa,
      grade: row.result.grade,
      failed: row.result.failed,
      position: row.position,
      outOf: rows.length,
    },
  };
}
