import type { Role, User } from "@/lib/types";
import { getDb } from "./db";
import { save } from "./repo";

const SESSION_KEY = "sm.session";
const ITERATIONS = 120_000;

function toB64(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = "";
  for (const b of arr) s += String.fromCharCode(b);
  return btoa(s);
}

function fromB64(b64: string): Uint8Array<ArrayBuffer> {
  const s = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(s.length));
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

function subtle(): SubtleCrypto {
  const s = globalThis.crypto?.subtle;
  if (!s) throw new Error("এই ব্রাউজারে নিরাপদ পাসওয়ার্ড যাচাই সম্ভব নয় — https দিয়ে খুলুন");
  return s;
}

export async function hashPassword(password: string, saltB64?: string): Promise<{ hash: string; salt: string }> {
  const salt = saltB64 ? fromB64(saltB64) : globalThis.crypto.getRandomValues(new Uint8Array(new ArrayBuffer(16)));
  const key = await subtle().importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await subtle().deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: ITERATIONS }, key, 256);
  return { hash: toB64(bits), salt: toB64(salt) };
}

function sameString(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function verifyPassword(user: Pick<User, "passwordHash" | "salt">, password: string): Promise<boolean> {
  if (!user.passwordHash || !user.salt) return false;
  const { hash } = await hashPassword(password, user.salt);
  return sameString(hash, user.passwordHash);
}

export function normalizeUsername(username: string): string {
  return username.trim().toLowerCase().replace(/\s+/g, "");
}

/** Deterministic id per username so the same user created on two offline devices merges. */
export function userIdFor(username: string): string {
  return `user-${normalizeUsername(username)}`;
}

export async function findUser(username: string): Promise<User | undefined> {
  const name = normalizeUsername(username);
  const rows = await getDb().users.where("username").equals(name).toArray();
  return rows.find((u) => !u.deleted);
}

export async function createUser(input: { username: string; name: string; role: Role; password: string; active?: boolean }): Promise<string> {
  const username = normalizeUsername(input.username);
  if (!/^[a-z0-9._-]{3,32}$/.test(username)) throw new Error("ইউজারনেম ৩-৩২ অক্ষরের ইংরেজি অক্ষর/সংখ্যা হতে হবে");
  if (input.password.length < 6) throw new Error("পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে");
  const existing = await findUser(username);
  if (existing) throw new Error("এই ইউজারনেম আগে থেকেই আছে");
  const { hash, salt } = await hashPassword(input.password);
  return save("users", { id: userIdFor(username), username, name: input.name.trim(), role: input.role, passwordHash: hash, salt, active: input.active ?? true });
}

export async function setPassword(userId: string, password: string): Promise<void> {
  if (password.length < 6) throw new Error("পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে");
  const { hash, salt } = await hashPassword(password);
  await save("users", { id: userId, passwordHash: hash, salt });
}

export interface Session {
  userId: string;
  at: number;
}

export function readSession(): Session | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Session;
    return typeof s?.userId === "string" ? s : null;
  } catch {
    return null;
  }
}

export function writeSession(userId: string | null) {
  if (typeof window === "undefined") return;
  if (userId) window.localStorage.setItem(SESSION_KEY, JSON.stringify({ userId, at: Date.now() } satisfies Session));
  else window.localStorage.removeItem(SESSION_KEY);
}

export async function login(username: string, password: string): Promise<User> {
  const user = await findUser(username);
  if (!user || !(await verifyPassword(user, password))) throw new Error("ইউজারনেম বা পাসওয়ার্ড ভুল");
  if (!user.active) throw new Error("এই অ্যাকাউন্টটি নিষ্ক্রিয় করা আছে");
  writeSession(user.id);
  return user;
}

export function logout() {
  writeSession(null);
}

/** Which roles may open each section of the app. */
export const ACCESS: Record<string, Role[]> = {
  dashboard: ["admin", "accountant", "teacher"],
  students: ["admin", "accountant", "teacher"],
  studentsEdit: ["admin"],
  staff: ["admin"],
  classes: ["admin"],
  attendance: ["admin", "teacher"],
  fees: ["admin", "accountant"],
  exams: ["admin", "teacher"],
  accounts: ["admin", "accountant"],
  notices: ["admin", "accountant", "teacher"],
  noticesEdit: ["admin"],
  reports: ["admin", "accountant", "teacher"],
  settings: ["admin"],
  profile: ["admin", "accountant", "teacher"],
};

export function can(role: Role | undefined, area: keyof typeof ACCESS): boolean {
  return !!role && ACCESS[area].includes(role);
}

export const ROLE_LABEL: Record<Role, string> = {
  admin: "অ্যাডমিন",
  accountant: "হিসাবরক্ষক",
  teacher: "শিক্ষক",
};
