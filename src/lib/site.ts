import { SCHOOL } from "./school";
import type { School, SiteContent, SiteSection } from "./types";

export const DEFAULT_SITE: SiteContent = {
  motto: SCHOOL.motto ?? "",
  about: SCHOOL.about ?? "",
  headMessage: "",
  headPhoto: "",
  officeHours: "",
  mapUrl: "",
  sections: [],
  showStats: true,
  showNotices: true,
  showTeachers: true,
  showResults: true,
  showPosts: true,
};

const str = (v: unknown, fallback: string, max = 20_000) => (typeof v === "string" ? v.slice(0, max) : fallback);
const bool = (v: unknown, fallback: boolean) => (typeof v === "boolean" ? v : fallback);

/** Website content of a school record with defaults filled in and odd values dropped. */
export function siteContent(school: Pick<School, "site"> | null | undefined): SiteContent {
  const s = (school?.site ?? {}) as Record<string, unknown>;
  const sections: SiteSection[] = Array.isArray(s.sections)
    ? s.sections
        .filter((x): x is Record<string, unknown> => !!x && typeof x === "object")
        .map((x, i) => ({ id: str(x.id, `s${i}`, 64) || `s${i}`, title: str(x.title, "", 200), body: str(x.body, "") }))
        .filter((x) => x.title.trim() || x.body.trim())
    : [];
  return {
    motto: str(s.motto, DEFAULT_SITE.motto, 300),
    about: str(s.about, DEFAULT_SITE.about),
    headMessage: str(s.headMessage, ""),
    headPhoto: typeof s.headPhoto === "string" && s.headPhoto.startsWith("data:image/") ? s.headPhoto : "",
    officeHours: str(s.officeHours, "", 300),
    mapUrl: safeHttpUrl(str(s.mapUrl, "", 2000)),
    sections,
    showStats: bool(s.showStats, true),
    showNotices: bool(s.showNotices, true),
    showTeachers: bool(s.showTeachers, true),
    showResults: bool(s.showResults, true),
    showPosts: bool(s.showPosts, true),
  };
}

/** The URL when it is http(s), otherwise "" (blocks javascript: and similar links). */
export function safeHttpUrl(value: string): string {
  const v = value.trim();
  if (!v) return "";
  try {
    const u = new URL(v);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : "";
  } catch {
    return "";
  }
}
