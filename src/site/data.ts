import "server-only";
import { unstable_cache } from "next/cache";
import { DEFAULT_SITE } from "@/lib/site";
import { SCHOOL } from "@/lib/school";
import { getDb } from "@/server/db";
import { loadNotices, loadPublicSite, loadTeachers, lookupResult, publicAccountId, type PublicNotice, type PublicSite, type PublicTeacher, type ResultLookup, type ResultQuery } from "@/server/public";

/** Cache tag of everything the website shows; the sync API clears it when that data changes. */
export const SITE_TAG = "public-site";

export interface SiteData extends PublicSite {
  /** false = no database or no cloud backup yet: the page shows school/config.json only. */
  live: boolean;
}

function fallback(): SiteData {
  return {
    live: false,
    school: { name: SCHOOL.name, nameEn: SCHOOL.nameEn, eiin: SCHOOL.eiin, established: SCHOOL.established, address: SCHOOL.address, phone: SCHOOL.phone, email: SCHOOL.email, headName: "", headTitle: SCHOOL.headTitle, logoVersion: "", headPhotoVersion: "" },
    site: { ...DEFAULT_SITE, showStats: false },
    stats: { students: 0, teachers: 0, classes: 0 },
    notices: [],
    exams: [],
    classes: [],
  };
}

async function account() {
  const db = await getDb();
  return { db, accountId: await publicAccountId(db) };
}

const cachedSite = unstable_cache(
  async (): Promise<PublicSite | null> => {
    const { db, accountId } = await account();
    return accountId ? loadPublicSite(db, accountId) : null;
  },
  ["public-site-v1"],
  { tags: [SITE_TAG], revalidate: 3600 },
);

const cachedNotices = unstable_cache(
  async (): Promise<PublicNotice[]> => {
    const { db, accountId } = await account();
    return accountId ? loadNotices(db, accountId, 200) : [];
  },
  ["public-notices-v1"],
  { tags: [SITE_TAG], revalidate: 3600 },
);

const cachedTeachers = unstable_cache(
  async (): Promise<PublicTeacher[]> => {
    const { db, accountId } = await account();
    return accountId ? loadTeachers(db, accountId) : [];
  },
  ["public-teachers-v1"],
  { tags: [SITE_TAG], revalidate: 3600 },
);

/**
 * Without DATABASE_URL (e.g. `npm run dev` before Vercel is set up) the website simply shows
 * school/config.json. The database is then never touched: a throw inside unstable_cache is
 * logged by Next.js itself.
 */
function hasDb(): boolean {
  return !!process.env.DATABASE_URL;
}

function logError(what: string, err: unknown) {
  console.error(`[site] ${what}:`, err);
}

export async function getSite(): Promise<SiteData> {
  if (!hasDb()) return fallback();
  try {
    const data = await cachedSite();
    return data ? { ...data, live: true } : fallback();
  } catch (err) {
    logError("site", err);
    return fallback();
  }
}

export async function getNotices(): Promise<PublicNotice[]> {
  if (!hasDb()) return [];
  try {
    return await cachedNotices();
  } catch (err) {
    logError("notices", err);
    return [];
  }
}

export async function getTeachers(): Promise<PublicTeacher[]> {
  if (!hasDb()) return [];
  try {
    return await cachedTeachers();
  } catch (err) {
    logError("teachers", err);
    return [];
  }
}

/** Not cached: each lookup reads the current marks. */
export async function findResult(q: ResultQuery): Promise<ResultLookup | { status: "error" }> {
  if (!hasDb()) return { status: "not-found" };
  try {
    const { db, accountId } = await account();
    if (!accountId) return { status: "not-found" };
    return await lookupResult(db, accountId, q);
  } catch (err) {
    logError("result", err);
    return { status: "error" };
  }
}

export function logoUrl(site: SiteData): string {
  return site.school.logoVersion ? `/media/school/logo?v=${site.school.logoVersion}` : "/icon-192.png";
}
