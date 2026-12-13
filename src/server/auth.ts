import { createHmac, pbkdf2 as pbkdf2Cb, randomBytes, randomUUID, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { isServerless, persistentSecret } from "./datadir";
import type { Queryable } from "./schema";

const pbkdf2 = promisify(pbkdf2Cb);
const scrypt = promisify(scryptCb) as (password: string, salt: Buffer, keylen: number, options: { N: number; r: number; p: number; maxmem: number }) => Promise<Buffer>;
const SCRYPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const TOKEN_TTL_SECONDS = 400 * 24 * 60 * 60;

export class AuthError extends Error {
  constructor(message: string, public status = 401) {
    super(message);
  }
}

let generatedSecret: string | null = null;

/** Signing key for login tokens: AUTH_SECRET, or on a self-hosted server one generated once in the data folder. */
export function secret(): string {
  const s = process.env.AUTH_SECRET;
  if (s) {
    if (s.length < 16) throw new Error("AUTH_SECRET কমপক্ষে ১৬ অক্ষরের হতে হবে");
    return s;
  }
  if (isServerless()) throw new Error("AUTH_SECRET সেট করা নেই (কমপক্ষে ১৬ অক্ষর)");
  generatedSecret ??= persistentSecret("auth-secret");
  return generatedSecret;
}

/** MAX_ACCOUNTS: how many schools this server accepts. Default 1 (one server per school); 0 = no limit. */
export function maxAccountsFromEnv(): number {
  const raw = process.env.MAX_ACCOUNTS?.trim();
  if (!raw) return 1;
  const n = Math.floor(Number(raw));
  return Number.isFinite(n) && n >= 0 ? n : 1;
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

/** Inserts an account unless the server already holds `maxAccounts` accounts (0 = no limit). Returns null when full. */
async function insertAccount(db: Queryable, login: string, schoolName: string, password: string, maxAccounts = 0): Promise<Account | null> {
  const id = randomUUID();
  const passwordHash = await hashPassword(password);
  const max = Math.max(0, Math.floor(maxAccounts));
  const res = await db.query<{ id: string }>(
    `INSERT INTO accounts (id, email, school_name, password_hash)
       SELECT $1, $2, $3, $4 WHERE $5::int = 0 OR (SELECT count(*) FROM accounts) < $5::int
     ON CONFLICT (email) DO NOTHING RETURNING id`,
    [id, login, schoolName, passwordHash, max],
  );
  return res.rows.length > 0 ? { id, email: login, schoolName } : null;
}

/**
 * Creates a cloud account with an email (older app versions). `maxAccounts` (env MAX_ACCOUNTS) caps how
 * many accounts this server accepts; a server deployed for a single school keeps it at 1.
 */
export async function registerAccount(db: Queryable, input: { email: unknown; password: unknown; schoolName: unknown }, opts: { maxAccounts?: number } = {}): Promise<Account> {
  const email = normalizeEmail(input.email);
  const password = typeof input.password === "string" ? input.password : "";
  const schoolName = typeof input.schoolName === "string" ? input.schoolName.trim().slice(0, 200) : "";
  if (!EMAIL_RE.test(email) || email.length > 200) throw new AuthError("সঠিক ইমেইল দিন", 400);
  if (password.length < 8 || password.length > 200) throw new AuthError("পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে", 400);
  if (!schoolName) throw new AuthError("স্কুলের নাম দিন", 400);
  const account = await insertAccount(db, email, schoolName, password, opts.maxAccounts ?? 0);
  if (!account) {
    const exists = await db.query(`SELECT 1 FROM accounts WHERE email = $1`, [email]);
    if (exists.rows.length > 0) throw new AuthError("এই ইমেইল দিয়ে আগেই অ্যাকাউন্ট খোলা হয়েছে — লগইন করুন", 409);
    throw new AuthError("এই সার্ভারে নতুন অ্যাকাউন্ট খোলা বন্ধ — স্কুলের ইউজারনেম ও পাসওয়ার্ড দিয়ে যুক্ত করুন", 403);
  }
  return account;
}

/* ------------------------- School login (app users) ------------------------- */

/** Same rules and PBKDF2 parameters as the app's own login (src/client/auth.ts). */
export function normalizeUsername(username: unknown): string {
  return typeof username === "string" ? username.trim().toLowerCase().replace(/\s+/g, "") : "";
}

const APP_PBKDF2_ITERATIONS = 120_000;

export async function appPasswordHash(password: string, saltB64: string): Promise<string> {
  const bits = await pbkdf2(password, Buffer.from(saltB64, "base64"), APP_PBKDF2_ITERATIONS, 32, "sha256");
  return bits.toString("base64");
}

async function verifyAppPassword(password: string, saltB64: string, hashB64: string): Promise<boolean> {
  const expected = Buffer.from(hashB64, "base64");
  const actual = Buffer.from(await appPasswordHash(password, saltB64), "base64");
  return expected.length > 0 && actual.length === expected.length && timingSafeEqual(actual, expected);
}

interface UserRow {
  account_id: string;
  data: { username?: unknown; passwordHash?: unknown; salt?: unknown; active?: unknown };
}

/**
 * Logs a device in to this server with the app's own username and password: the users that devices
 * have synced here are the server's users too, so one login works in the app, on every device and
 * for the server. With `claim`, the first login on an empty server connects it to that school.
 */
export async function schoolLogin(
  db: Queryable,
  input: { username: unknown; password: unknown; schoolName?: unknown },
  opts: { claim?: boolean; maxAccounts?: number } = {},
): Promise<{ account: Account; created: boolean }> {
  const username = normalizeUsername(input.username);
  const password = typeof input.password === "string" ? input.password : "";
  if (!username || username.length > 200 || !password || password.length > 200) throw new AuthError("ইউজারনেম ও পাসওয়ার্ড দিন", 400);

  // 1. The school's users, as synced from the app.
  const users = await db.query<UserRow>(
    `SELECT account_id, data FROM records WHERE tbl = 'users' AND deleted = false AND data->>'username' = $1`,
    [username],
  );
  for (const row of users.rows) {
    const { passwordHash, salt, active } = row.data;
    if (typeof passwordHash !== "string" || typeof salt !== "string") continue;
    if (!(await verifyAppPassword(password, salt, passwordHash))) continue;
    if (active === false) throw new AuthError("এই ইউজার নিষ্ক্রিয় করা আছে", 403);
    return { account: await getAccount(db, row.account_id), created: false };
  }

  // 2. The login the server was first connected with (until that user's own record arrives), or an
  //    account opened with an email by an older app version.
  const acc = await db.query<{ id: string; email: string; school_name: string; password_hash: string }>(
    `SELECT id, email, school_name, password_hash FROM accounts WHERE email = $1`,
    [username],
  );
  const row = acc.rows[0];
  if (row && (await verifyPassword(password, row.password_hash))) {
    // Once the user's own record is here, its current password is the only one that counts.
    const own = await db.query(`SELECT 1 FROM records WHERE account_id = $1 AND tbl = 'users' AND data->>'username' = $2 LIMIT 1`, [row.id, username]);
    if (own.rows.length === 0) return { account: { id: row.id, email: row.email, schoolName: row.school_name }, created: false };
  }

  // 3. Connect an empty server to this school.
  if (opts.claim && !row && users.rows.length === 0 && password.length >= 6) {
    const schoolName = (typeof input.schoolName === "string" ? input.schoolName.trim().slice(0, 200) : "") || "School";
    const account = await insertAccount(db, username, schoolName, password, opts.maxAccounts ?? 1);
    if (account) return { account, created: true };
  }
  throw new AuthError("ইউজারনেম বা পাসওয়ার্ড ভুল");
}

/**
 * Sets a new password for a school user on the server (recovery when the only admin forgot theirs).
 * The changed user record syncs to every device like any other edit.
 */
export async function resetUserPassword(db: Queryable, accountId: string, username: unknown, password: string, now = Date.now()): Promise<{ id: string; data: Record<string, unknown>; updatedAt: number } | null> {
  const name = normalizeUsername(username);
  if (password.length < 6 || password.length > 200) throw new AuthError("পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে", 400);
  const res = await db.query<{ id: string; data: Record<string, unknown>; updated_at: string }>(
    `SELECT id, data, updated_at FROM records WHERE account_id = $1 AND tbl = 'users' AND deleted = false AND data->>'username' = $2`,
    [accountId, name],
  );
  const row = res.rows[0];
  if (!row) return null;
  const salt = randomBytes(16).toString("base64");
  const updatedAt = Math.max(now, Number(row.updated_at) + 1);
  return { id: row.id, updatedAt, data: { ...row.data, salt, passwordHash: await appPasswordHash(password, salt), active: true, updatedAt } };
}

/** Signature the reset-password command makes with the server's secret (it runs on the server itself). */
export function recoverySignature(username: string, timestamp: number): string {
  return createHmac("sha256", secret()).update(`reset-password\n${normalizeUsername(username)}\n${timestamp}`).digest("base64url");
}

export function verifyRecoverySignature(username: string, timestamp: number, signature: unknown, now = Date.now()): void {
  if (typeof signature !== "string" || !Number.isFinite(timestamp) || Math.abs(now - timestamp) > 5 * 60_000) throw new AuthError("অনুমতি নেই", 403);
  const expected = Buffer.from(recoverySignature(username, timestamp));
  const given = Buffer.from(signature);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) throw new AuthError("অনুমতি নেই", 403);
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
