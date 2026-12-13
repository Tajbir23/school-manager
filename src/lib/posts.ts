import { isISODate } from "./bn";
import type { PostKind } from "./types";

export const POST_KINDS: { value: PostKind; label: string }[] = [
  { value: "program", label: "কর্মসূচি" },
  { value: "event", label: "ইভেন্ট" },
  { value: "blog", label: "ব্লগ" },
];

export const POST_LIMITS = {
  images: 20,
  title: 200,
  summary: 300,
  body: 50_000,
  caption: 200,
  /** Data URL length of a full picture and of its thumbnail (a post image record stays under the sync limit). */
  imageChars: 300_000,
  thumbChars: 40_000,
} as const;

export function isPostKind(v: unknown): v is PostKind {
  return v === "program" || v === "event" || v === "blog";
}

export function postKindLabel(kind: string): string {
  return POST_KINDS.find((k) => k.value === kind)?.label ?? "ব্লগ";
}

/** The summary, or the start of the body on one line. */
export function postExcerpt(summary: string, body: string, max = 180): string {
  const s = summary.trim();
  if (s) return s;
  const flat = body.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).trim()}…`;
}

/** A programme or event that has not taken place yet. */
export function isUpcoming(p: { kind: string; eventDate: string }, today: string): boolean {
  return p.kind !== "blog" && isISODate(p.eventDate) && p.eventDate >= today;
}

/** Today in Bangladesh (the server may run in UTC). */
export function todayInDhaka(now = new Date()): string {
  return new Date(now.getTime() + 6 * 3600_000).toISOString().slice(0, 10);
}
