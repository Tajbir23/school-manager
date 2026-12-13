const BN_DIGITS = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];

/** 123 -> "১২৩" */
export function bnDigits(value: string | number): string {
  return String(value).replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)]);
}

/** "১২৩" -> "123" (other characters are kept). */
export function enDigits(value: string): string {
  return value.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));
}

/** Parses user input that may contain Bangla digits or commas. Returns NaN when it is not a number. */
export function parseNumber(value: string | number | null | undefined): number {
  if (typeof value === "number") return value;
  if (value == null) return NaN;
  const cleaned = enDigits(String(value)).replace(/[,\s]/g, "");
  if (cleaned === "" || !/^-?\d*\.?\d+$/.test(cleaned)) return NaN;
  return Number(cleaned);
}

/** South-Asian grouping: 1234567.5 -> "12,34,567.5" */
export function groupNumber(value: number, fractionDigits = 0): string {
  const negative = value < 0;
  const fixed = Math.abs(value).toFixed(fractionDigits);
  const [intPart, frac] = fixed.split(".");
  let grouped = intPart;
  if (intPart.length > 3) {
    const last3 = intPart.slice(-3);
    const rest = intPart.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
    grouped = `${rest},${last3}`;
  }
  return `${negative ? "-" : ""}${grouped}${frac ? `.${frac}` : ""}`;
}

/** Number in Bangla digits with grouping. */
export function bnNumber(value: number, fractionDigits = 0): string {
  if (!Number.isFinite(value)) return "০";
  return bnDigits(groupNumber(value, fractionDigits));
}

/** Money: ৳ ১২,৩৪৫ (paisa shown only when present). */
export function taka(value: number): string {
  const v = Number.isFinite(value) ? value : 0;
  const hasFraction = Math.round(v * 100) % 100 !== 0;
  return `৳ ${bnNumber(v, hasFraction ? 2 : 0)}`;
}

const WORDS = [
  "শূন্য", "এক", "দুই", "তিন", "চার", "পাঁচ", "ছয়", "সাত", "আট", "নয়",
  "দশ", "এগারো", "বারো", "তেরো", "চৌদ্দ", "পনেরো", "ষোলো", "সতেরো", "আঠারো", "উনিশ",
  "বিশ", "একুশ", "বাইশ", "তেইশ", "চব্বিশ", "পঁচিশ", "ছাব্বিশ", "সাতাশ", "আটাশ", "ঊনত্রিশ",
  "ত্রিশ", "একত্রিশ", "বত্রিশ", "তেত্রিশ", "চৌত্রিশ", "পঁয়ত্রিশ", "ছত্রিশ", "সাঁইত্রিশ", "আটত্রিশ", "ঊনচল্লিশ",
  "চল্লিশ", "একচল্লিশ", "বিয়াল্লিশ", "তেতাল্লিশ", "চুয়াল্লিশ", "পঁয়তাল্লিশ", "ছেচল্লিশ", "সাতচল্লিশ", "আটচল্লিশ", "ঊনপঞ্চাশ",
  "পঞ্চাশ", "একান্ন", "বায়ান্ন", "তিপ্পান্ন", "চুয়ান্ন", "পঞ্চান্ন", "ছাপ্পান্ন", "সাতান্ন", "আটান্ন", "ঊনষাট",
  "ষাট", "একষট্টি", "বাষট্টি", "তেষট্টি", "চৌষট্টি", "পঁয়ষট্টি", "ছেষট্টি", "সাতষট্টি", "আটষট্টি", "ঊনসত্তর",
  "সত্তর", "একাত্তর", "বাহাত্তর", "তিয়াত্তর", "চুয়াত্তর", "পঁচাত্তর", "ছিয়াত্তর", "সাতাত্তর", "আটাত্তর", "ঊনআশি",
  "আশি", "একাশি", "বিরাশি", "তিরাশি", "চুরাশি", "পঁচাশি", "ছিয়াশি", "সাতাশি", "অষ্টাশি", "ঊননব্বই",
  "নব্বই", "একানব্বই", "বিরানব্বই", "তিরানব্বই", "চুরানব্বই", "পঁচানব্বই", "ছিয়ানব্বই", "সাতানব্বই", "আটানব্বই", "নিরানব্বই",
];

function intToWords(n: number): string {
  if (n < 100) return WORDS[n];
  const parts: string[] = [];
  const crore = Math.floor(n / 10_000_000);
  if (crore > 0) parts.push(`${intToWords(crore)} কোটি`);
  let rest = n % 10_000_000;
  const lakh = Math.floor(rest / 100_000);
  if (lakh > 0) parts.push(`${WORDS[lakh]} লক্ষ`);
  rest %= 100_000;
  const thousand = Math.floor(rest / 1000);
  if (thousand > 0) parts.push(`${WORDS[thousand]} হাজার`);
  rest %= 1000;
  const hundred = Math.floor(rest / 100);
  if (hundred > 0) parts.push(`${WORDS[hundred]}শত`);
  rest %= 100;
  if (rest > 0) parts.push(WORDS[rest]);
  return parts.join(" ");
}

/** 1500.5 -> "এক হাজার পাঁচশত টাকা পঞ্চাশ পয়সা মাত্র" */
export function takaInWords(amount: number): string {
  if (!Number.isFinite(amount) || amount < 0) return "";
  const totalPaisa = Math.round(amount * 100);
  const whole = Math.floor(totalPaisa / 100);
  const paisa = totalPaisa % 100;
  let text = `${intToWords(whole)} টাকা`;
  if (paisa > 0) text += ` ${WORDS[paisa]} পয়সা`;
  return `${text} মাত্র`;
}

export const BN_MONTHS = [
  "জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন",
  "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর",
];
export const BN_WEEKDAYS = ["রবিবার", "সোমবার", "মঙ্গলবার", "বুধবার", "বৃহস্পতিবার", "শুক্রবার", "শনিবার"];

const pad = (n: number) => String(n).padStart(2, "0");

/** Local date as YYYY-MM-DD. */
export function todayISO(date = new Date()): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Local month as YYYY-MM. */
export function thisMonth(date = new Date()): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
}

export function isISODate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

/** "2026-03-05" -> "০৫/০৩/২০২৬" */
export function bnDate(iso: string | undefined | null): string {
  if (!iso || !isISODate(iso)) return "";
  const [y, m, d] = iso.split("-");
  return bnDigits(`${d}/${m}/${y}`);
}

/** "2026-03-05" -> "৫ মার্চ ২০২৬" */
export function bnDateLong(iso: string | undefined | null): string {
  if (!iso || !isISODate(iso)) return "";
  const [y, m, d] = iso.split("-").map(Number);
  return `${bnDigits(d)} ${BN_MONTHS[m - 1]} ${bnDigits(y)}`;
}

/** "2026-03" -> "মার্চ ২০২৬" */
export function bnMonth(ym: string | undefined | null): string {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return "";
  const [y, m] = ym.split("-").map(Number);
  if (m < 1 || m > 12) return "";
  return `${BN_MONTHS[m - 1]} ${bnDigits(y)}`;
}

/** Number of days in a YYYY-MM month. */
export function daysInMonth(ym: string): number {
  const [y, m] = ym.split("-").map(Number);
  return new Date(y, m, 0).getDate();
}

/** All YYYY-MM months from `from` to `to` inclusive. */
export function monthRange(from: string, to: string): string[] {
  const out: string[] = [];
  let [y, m] = from.split("-").map(Number);
  const [ty, tm] = to.split("-").map(Number);
  if (!y || !m || !ty || !tm) return out;
  while (y < ty || (y === ty && m <= tm)) {
    out.push(`${y}-${pad(m)}`);
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
    if (out.length > 1200) break;
  }
  return out;
}

/** Age in full years at a given date. */
export function ageOn(dobISO: string, onISO = todayISO()): number | null {
  if (!isISODate(dobISO) || !isISODate(onISO)) return null;
  const [y1, m1, d1] = dobISO.split("-").map(Number);
  const [y2, m2, d2] = onISO.split("-").map(Number);
  let age = y2 - y1;
  if (m2 < m1 || (m2 === m1 && d2 < d1)) age--;
  return age >= 0 ? age : null;
}

/** Bangla-aware string compare for sorting names. */
export function compareText(a: string, b: string): number {
  return (a ?? "").localeCompare(b ?? "", "bn");
}

/** Titles written before a name (মোঃ, মোসাঃ, Md., ড. …). Ones without a final dot or ঃ need a space after them. */
const NAME_TITLES =
  /^(?:(?:মোঃ|মো:|মো\.|মোসাঃ|মোছাঃ|মোসাম্মৎ|মোসা\.|ডঃ|ডাঃ|ড\.|ডা\.|md\.|mst\.|mrs\.|mr\.|ms\.|dr\.)\s*|(?:মোহাম্মদ|মুহাম্মদ|মোহাম্মাদ|মিসেস|মিস|জনাব|বেগম|প্রফেসর|অধ্যাপক|শ্রীমতী|শ্রী|md|mohammad|muhammad|mst|mrs|mr|ms|dr)\s+)+/iu;

const graphemes = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter("bn", { granularity: "grapheme" }) : null;

/**
 * The letter shown in place of a photo: the first letter of the name itself, skipping titles such as
 * "মোঃ" (otherwise most people would get the same "ম"), with its vowel sign or conjunct kept whole.
 */
export function nameInitial(name: string): string {
  const full = (name ?? "").trim();
  const rest = full.replace(NAME_TITLES, "").trim() || full;
  if (!rest) return "?";
  const parts = graphemes ? [...graphemes.segment(rest)].map((s) => s.segment) : [...rest];
  let first = parts[0];
  // Older segmenters split a conjunct after the hasanta (শ্ + রা); keep it as one letter (শ্রা).
  for (let i = 1; first.endsWith("\u09CD") && i < parts.length; i++) first += parts[i];
  return first.toUpperCase();
}
