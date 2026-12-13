// Loads and validates school/config.json — the one file that changes from school to school.
// Used by the build scripts (desktop, android, icons); the app itself imports src/lib/school.ts.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const root = join(dirname(fileURLToPath(import.meta.url)), "..");
export const schoolDir = join(root, "school");

const APP_ID = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const REPO = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const ASCII_NAME = /^[A-Za-z0-9][A-Za-z0-9 .,'&()-]*$/;

/** Returns a list of problems (empty when the config is valid). */
export function validateSchoolConfig(c) {
  const errors = [];
  const str = (k) => typeof c?.[k] === "string";
  if (!c || typeof c !== "object") return ["config must be a JSON object"];
  for (const k of ["name", "nameEn", "shortName", "eiin", "established", "address", "phone", "email", "headTitle", "motto", "about", "appId", "slug", "apiUrl", "githubRepo"]) {
    if (!str(k)) errors.push(`"${k}" must be a string`);
  }
  if (errors.length) return errors;
  if (!c.name.trim()) errors.push(`"name" is required`);
  if (!ASCII_NAME.test(c.nameEn)) errors.push(`"nameEn" must be English letters/digits (used for the Windows installer and app folder)`);
  if (!c.shortName.trim()) errors.push(`"shortName" is required (Android launcher label)`);
  if (!APP_ID.test(c.appId)) errors.push(`"appId" must look like bd.schoolmanager.myschool (lowercase, dot separated)`);
  if (!SLUG.test(c.slug)) errors.push(`"slug" must be lowercase letters, digits and dashes`);
  if (c.githubRepo && !REPO.test(c.githubRepo)) errors.push(`"githubRepo" must be owner/repo`);
  if (c.apiUrl && !/^https?:\/\/[^\s/]+/.test(c.apiUrl)) errors.push(`"apiUrl" must start with https://`);
  return errors;
}

export function loadSchoolConfig() {
  const file = join(schoolDir, "config.json");
  const config = JSON.parse(readFileSync(file, "utf8"));
  const errors = validateSchoolConfig(config);
  if (errors.length) throw new Error(`school/config.json is invalid:\n - ${errors.join("\n - ")}`);
  return config;
}

/** The school's logo: school/logo.png if present, otherwise school/logo.svg. */
export function schoolLogoPath() {
  for (const name of ["logo.png", "logo.svg"]) {
    const p = join(schoolDir, name);
    if (existsSync(p)) return p;
  }
  throw new Error("school/logo.png or school/logo.svg is missing");
}
