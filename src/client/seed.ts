import type { ClassRoom, FeeHead, Subject } from "@/lib/types";
import { getDb } from "./db";
import { saveMany, type Draft } from "./repo";
import { createUser } from "./auth";
import { SCHOOL } from "@/lib/school";

/** Default Bangladesh class list. Fixed ids so two devices set up offline merge cleanly. */
export const DEFAULT_CLASSES: { id: string; name: string; order: number }[] = [
  { id: "class-play", name: "প্লে", order: 1 },
  { id: "class-nursery", name: "নার্সারি", order: 2 },
  { id: "class-kg", name: "কেজি", order: 3 },
  { id: "class-1", name: "প্রথম শ্রেণি", order: 11 },
  { id: "class-2", name: "দ্বিতীয় শ্রেণি", order: 12 },
  { id: "class-3", name: "তৃতীয় শ্রেণি", order: 13 },
  { id: "class-4", name: "চতুর্থ শ্রেণি", order: 14 },
  { id: "class-5", name: "পঞ্চম শ্রেণি", order: 15 },
  { id: "class-6", name: "ষষ্ঠ শ্রেণি", order: 16 },
  { id: "class-7", name: "সপ্তম শ্রেণি", order: 17 },
  { id: "class-8", name: "অষ্টম শ্রেণি", order: 18 },
  { id: "class-9", name: "নবম শ্রেণি", order: 19 },
  { id: "class-10", name: "দশম শ্রেণি", order: 20 },
];

const PRE_PRIMARY = ["বাংলা", "ইংরেজি", "গণিত", "অংকন"];
const PRIMARY = ["বাংলা", "ইংরেজি", "গণিত", "বিজ্ঞান", "বাংলাদেশ ও বিশ্বপরিচয়", "ধর্ম ও নৈতিক শিক্ষা"];
const SECONDARY = ["বাংলা", "ইংরেজি", "গণিত", "বিজ্ঞান", "ইতিহাস ও সামাজিক বিজ্ঞান", "ডিজিটাল প্রযুক্তি", "ধর্ম ও নৈতিক শিক্ষা", "স্বাস্থ্য সুরক্ষা", "জীবন ও জীবিকা", "শিল্প ও সংস্কৃতি"];

export function defaultSubjectNames(classId: string): string[] {
  const order = DEFAULT_CLASSES.find((c) => c.id === classId)?.order ?? 0;
  if (order <= 3) return PRE_PRIMARY;
  if (order <= 15) return PRIMARY;
  return SECONDARY;
}

export function defaultSubjects(classId: string): Draft<"subjects">[] {
  return defaultSubjectNames(classId).map((name, i) => ({
    id: `${classId}-sub-${i + 1}`,
    classId,
    name,
    code: String(101 + i),
    fullMarks: 100,
    passMarks: 33,
    optional: false,
    order: i + 1,
  }));
}

export const DEFAULT_FEE_HEADS: Draft<"feeHeads">[] = [
  { id: "fee-tuition", name: "মাসিক বেতন", monthly: true, defaultAmount: 500, classAmounts: {}, order: 1 },
  { id: "fee-admission", name: "ভর্তি ফি", monthly: false, defaultAmount: 2000, classAmounts: {}, order: 2 },
  { id: "fee-session", name: "সেশন ফি", monthly: false, defaultAmount: 1000, classAmounts: {}, order: 3 },
  { id: "fee-exam", name: "পরীক্ষার ফি", monthly: false, defaultAmount: 300, classAmounts: {}, order: 4 },
];

export interface SetupInput {
  schoolName: string;
  eiin: string;
  address: string;
  phone: string;
  adminName: string;
  username: string;
  password: string;
}

/** First-run setup: school profile, admin account, default classes, subjects and fee heads. */
export async function setupSchool(input: SetupInput): Promise<string> {
  const year = new Date().getFullYear();
  await saveMany("school", [
    {
      id: "school",
      name: input.schoolName.trim(),
      nameEn: SCHOOL.nameEn,
      eiin: input.eiin.trim(),
      address: input.address.trim(),
      phone: input.phone.trim(),
      email: SCHOOL.email,
      website: "",
      established: SCHOOL.established,
      headName: "",
      headTitle: SCHOOL.headTitle || "প্রধান শিক্ষক",
      logo: "",
      academicYear: year,
      receiptNote: "",
    },
  ]);
  const db = getDb();
  const existingClasses = new Set((await db.classes.toArray()).map((c) => c.id));
  const classes: Draft<"classes">[] = DEFAULT_CLASSES.filter((c) => !existingClasses.has(c.id)).map((c) => ({ ...c, sections: ["ক"] }) satisfies Partial<ClassRoom>);
  await saveMany("classes", classes);
  const existingSubjects = new Set((await db.subjects.toArray()).map((s) => s.id));
  const subjects = DEFAULT_CLASSES.flatMap((c) => defaultSubjects(c.id)).filter((s) => !existingSubjects.has(s.id!)) as Draft<"subjects">[];
  await saveMany("subjects", subjects as Partial<Subject>[]);
  const existingHeads = new Set((await db.feeHeads.toArray()).map((h) => h.id));
  await saveMany("feeHeads", DEFAULT_FEE_HEADS.filter((h) => !existingHeads.has(h.id!)) as Partial<FeeHead>[]);
  return createUser({ username: input.username, name: input.adminName, role: "admin", password: input.password });
}
