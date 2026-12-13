import { SCHOOL } from "./school";

/** Name of the software itself (shown as "Powered by"). The school's own name comes from school/config.json. */
export const SOFTWARE_NAME = "স্কুল ম্যানেজার";
export const SOFTWARE_NAME_EN = "School Manager";
export const APP_NAME = SCHOOL.name;
export const APP_NAME_EN = SCHOOL.nameEn;
export const APP_TAGLINE = "স্কুল ব্যবস্থাপনা সফটওয়্যার — ইন্টারনেট ছাড়াও চলে, নেট এলে নিজে থেকেই ক্লাউডে ব্যাকআপ";
export const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? "0.0.0";
export const BUILD_TARGET = (process.env.NEXT_PUBLIC_TARGET ?? "web") as "web" | "app";
/** GitHub repository (owner/repo) whose releases deliver app updates. CI sets it to the building repository. */
export const GITHUB_REPO = process.env.NEXT_PUBLIC_GITHUB_REPO || SCHOOL.githubRepo;
/** Cloud server used by the Android/Desktop apps. The website itself uses its own origin. */
export const DEFAULT_API_URL = (process.env.NEXT_PUBLIC_API_URL || SCHOOL.apiUrl).replace(/\/+$/, "");

/** Every table that is stored locally and backed up to the cloud. */
export const SYNC_TABLES = [
  "school",
  "users",
  "classes",
  "subjects",
  "students",
  "staff",
  "attendance",
  "feeHeads",
  "payments",
  "exams",
  "marks",
  "transactions",
  "notices",
  "roles",
  "posts",
  "postImages",
] as const;
export type SyncTable = (typeof SYNC_TABLES)[number];

export function isSyncTable(value: unknown): value is SyncTable {
  return typeof value === "string" && (SYNC_TABLES as readonly string[]).includes(value);
}

/** Limits shared by the client and the sync server. */
export const SYNC_LIMITS = {
  pushMaxRecords: 300,
  pushMaxBytes: 1_500_000,
  pullPageSize: 500,
  /** A pull page also stops after about this much data (pictures are large). */
  pullMaxBytes: 4_000_000,
  recordMaxBytes: 400_000,
} as const;
