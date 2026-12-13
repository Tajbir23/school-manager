import { createHmac, randomBytes, randomUUID, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { Queryable } from "./schema";

const scrypt = promisify(scryptCb) as (password: string, salt: Buffer, keylen: number, options: { N: number; r: number; p: number; maxmem: number }) => Promise<Buffer>;
const SCRYPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const TOKEN_TTL_SECONDS = 400 * 24 * 60 * 60;

export class AuthError extends Error {
  constructor(message: string, public status = 401) {
    super(message);
  }
}

function secret(): string {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 16) throw new Error("AUTH_SECRET সেট করা নেই (কমপক্ষে ১৬ অক্ষর)");
  return s;
}

const b64url = (buf: Buffer | string) => Buffer.from(buf).toString("base64url");

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, 64, SCRYPT);
  return `scrypt$${salt.toString("base64")}$${hash.toString("base64")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algo, saltB64, hashB64] = stored.split("$");
  if (algo !== "scrypt" || !saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, "base64");
  const actual = await scrypt(password, Buffer.from(saltB64, "base64"), expected.length, SCRYPT);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function signToken(accountId: string, nowSeconds = Math.floor(Date.now() / 1000)): string {
  const payload = b64url(JSON.stringify({ aid: accountId, iat: nowSeconds, exp: nowSeconds + TOKEN_TTL_SECONDS }));
  const sig = createHmac("sha256", secret()).update(payload).digest("base64url");
  return `sm1.${payload}.${sig}`;
}

export function verifyToken(token: string, nowSeconds = Math.floor(Date.now() / 1000)): string {
  const [v, payload, sig] = token.split(".");
  if (v !== "sm1" || !payload || !sig) throw new AuthError("অবৈধ টোকেন");
  const expected = createHmac("sha256", secret()).update(payload).digest();
  const given = Buffer.from(sig, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) throw new AuthError("অবৈধ টোকেন");
  let data: { aid?: unknown; exp?: unknown };
  try {
    data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    throw new AuthError("অবৈধ টোকেন");
  }
  if (typeof data.aid !== "string" || typeof data.exp !== "number") throw new AuthError("অবৈধ টোকেন");
  if (data.exp < nowSeconds) throw new AuthError("সেশনের মেয়াদ শেষ, আবার লগইন করুন");
  return data.aid;
}

export interface Account {
  id: string;
  email: string;
  schoolName: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(email: unknown): string {
  return typeof email === "string" ? email.trim().toLowerCase() : "";
}

/**
 * Creates a cloud account. `maxAccounts` (env MAX_ACCOUNTS) caps how many accounts this server accepts;
 * a server deployed for a single school sets it to 1 so nobody else can open an account on it.
 */
export async function registerAccount(db: Queryable, input: { email: unknown; password: unknown; schoolName: unknown }, opts: { maxAccounts?: number } = {}): Promise<Account> {
  const email = normalizeEmail(input.email);
  const password = typeof input.password === "string" ? input.password : "";
  const schoolName = typeof input.schoolName === "string" ? input.schoolName.trim().slice(0, 200) : "";
  if (!EMAIL_RE.test(email) || email.length > 200) throw new AuthError("সঠিক ইমেইল দিন", 400);
  if (password.length < 8 || password.length > 200) throw new AuthError("পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে", 400);
  if (!schoolName) throw new AuthError("স্কুলের নাম দিন", 400);
  const id = randomUUID();
  const passwordHash = await hashPassword(password);
  const max = Math.max(0, Math.floor(opts.maxAccounts ?? 0));
  const res = await db.query<{ id: string }>(
    `INSERT INTO accounts (id, email, school_name, password_hash)
       SELECT $1, $2, $3, $4 WHERE $5::int = 0 OR (SELECT count(*) FROM accounts) < $5::int
     ON CONFLICT (email) DO NOTHING RETURNING id`,
    [id, email, schoolName, passwordHash, max],
  );
  if (res.rows.length === 0) {
    const exists = await db.query(`SELECT 1 FROM accounts WHERE email = $1`, [email]);
    if (exists.rows.length > 0) throw new AuthError("এই ইমেইল দিয়ে আগেই অ্যাকাউন্ট খোলা হয়েছে — লগইন করুন", 409);
    throw new AuthError("এই সার্ভারে নতুন অ্যাকাউন্ট খোলা বন্ধ — স্কুলের ক্লাউড অ্যাকাউন্ট দিয়ে লগইন করুন (\"আগের অ্যাকাউন্ট\")", 403);
  }
  return { id, email, schoolName };
}

export async function loginAccount(db: Queryable, input: { email: unknown; password: unknown }): Promise<Account> {
  const email = normalizeEmail(input.email);
  const password = typeof input.password === "string" ? input.password : "";
  const res = await db.query<{ id: string; email: string; school_name: string; password_hash: string }>(
    `SELECT id, email, school_name, password_hash FROM accounts WHERE email = $1`,
    [email],
  );
  const row = res.rows[0];
  if (!row || !(await verifyPassword(password, row.password_hash))) throw new AuthError("ইমেইল বা পাসওয়ার্ড ভুল");
  return { id: row.id, email: row.email, schoolName: row.school_name };
}

export async function getAccount(db: Queryable, id: string): Promise<Account> {
  const res = await db.query<{ id: string; email: string; school_name: string }>(`SELECT id, email, school_name FROM accounts WHERE id = $1`, [id]);
  const row = res.rows[0];
  if (!row) throw new AuthError("অ্যাকাউন্ট পাওয়া যায়নি");
  return { id: row.id, email: row.email, schoolName: row.school_name };
}

export async function changePassword(db: Queryable, id: string, current: unknown, next: unknown): Promise<void> {
  const res = await db.query<{ password_hash: string }>(`SELECT password_hash FROM accounts WHERE id = $1`, [id]);
  const row = res.rows[0];
  if (!row || typeof current !== "string" || !(await verifyPassword(current, row.password_hash))) throw new AuthError("বর্তমান পাসওয়ার্ড ভুল", 400);
  if (typeof next !== "string" || next.length < 8 || next.length > 200) throw new AuthError("নতুন পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে", 400);
  await db.query(`UPDATE accounts SET password_hash = $2 WHERE id = $1`, [id, await hashPassword(next)]);
}

export function bearer(req: Request): string {
  const h = req.headers.get("authorization") ?? "";
  const m = /^Bearer\s+(.+)$/i.exec(h);
  if (!m) throw new AuthError("লগইন প্রয়োজন");
  return m[1].trim();
}
