import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  AuthError,
  appPasswordHash,
  maxAccountsFromEnv,
  recoverySignature,
  registerAccount,
  resetUserPassword,
  schoolLogin,
  secret,
  verifyRecoverySignature,
} from "@/server/auth";
import { pushChanges } from "@/server/sync";
import { pgliteDatabase } from "./helpers";

process.env.AUTH_SECRET = "test-secret-that-is-long-enough-123";

/** The app hashes passwords with WebCrypto PBKDF2 (src/client/auth.ts); do exactly the same here. */
async function appHash(password: string, saltB64: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: Buffer.from(saltB64, "base64"), iterations: 120_000 }, key, 256);
  return Buffer.from(bits).toString("base64");
}

async function userRecord(username: string, password: string, extra: Record<string, unknown> = {}, updatedAt = Date.now()) {
  const salt = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("base64");
  const data = { id: `user-${username}`, username, name: username, role: "admin", salt, passwordHash: await appHash(password, salt), active: true, updatedAt, ...extra };
  return { tbl: "users", id: data.id, updatedAt, deleted: false, data };
}

let db: ReturnType<typeof pgliteDatabase>;
beforeEach(async () => {
  db = pgliteDatabase();
  const { migrate } = await import("@/server/schema");
  await migrate(db);
});

describe("school login (same username and password as the app)", () => {
  it("hashes passwords exactly like the app", async () => {
    const salt = Buffer.from("0123456789abcdef").toString("base64");
    expect(await appPasswordHash("গোপন-pass-১২৩", salt)).toBe(await appHash("গোপন-pass-১২৩", salt));
  });

  it("connects an empty server to the first school, then refuses other logins", async () => {
    const first = await schoolLogin(db, { username: " Admin ", password: "admin-pass", schoolName: "আদর্শ" }, { claim: true, maxAccounts: 1 });
    expect(first.created).toBe(true);
    expect(first.account.email).toBe("admin");
    // Same login again (e.g. second device before data arrived): same school.
    const again = await schoolLogin(db, { username: "admin", password: "admin-pass" }, { claim: true, maxAccounts: 1 });
    expect(again).toMatchObject({ created: false, account: { id: first.account.id } });
    // Someone else cannot take a server that already has a school.
    await expect(schoolLogin(db, { username: "intruder", password: "whatever-1" }, { claim: true, maxAccounts: 1 })).rejects.toMatchObject({ status: 401 });
    await expect(schoolLogin(db, { username: "admin", password: "wrong-pass" }, { claim: true, maxAccounts: 1 })).rejects.toMatchObject({ status: 401 });
  });

  it("does not claim without the claim flag", async () => {
    await expect(schoolLogin(db, { username: "admin", password: "admin-pass" })).rejects.toBeInstanceOf(AuthError);
  });

  it("logs in every synced user, and the app's current password replaces the first one", async () => {
    const { account } = await schoolLogin(db, { username: "admin", password: "old-pass" }, { claim: true });
    await pushChanges(db, account.id, [await userRecord("admin", "new-pass"), await userRecord("teacher1", "teach-pass", { role: "teacher" })]);

    await expect(schoolLogin(db, { username: "admin", password: "new-pass" })).resolves.toMatchObject({ account: { id: account.id } });
    await expect(schoolLogin(db, { username: "TEACHER1", password: "teach-pass" })).resolves.toMatchObject({ account: { id: account.id } });
    // The password the server was first connected with stops working once the user's record is here.
    await expect(schoolLogin(db, { username: "admin", password: "old-pass" })).rejects.toMatchObject({ status: 401 });
  });

  it("refuses deactivated and deleted users", async () => {
    const { account } = await schoolLogin(db, { username: "admin", password: "admin-pass" }, { claim: true });
    await pushChanges(db, account.id, [await userRecord("left", "left-pass", { active: false }), { ...(await userRecord("gone", "gone-pass")), deleted: true }]);
    await expect(schoolLogin(db, { username: "left", password: "left-pass" })).rejects.toMatchObject({ status: 403 });
    await expect(schoolLogin(db, { username: "gone", password: "gone-pass" })).rejects.toMatchObject({ status: 401 });
  });

  it("still accepts accounts opened with an email by older versions", async () => {
    const acc = await registerAccount(db, { email: "office@school.bd", password: "secret-pass", schoolName: "আদর্শ" });
    await expect(schoolLogin(db, { username: "Office@School.bd", password: "secret-pass" })).resolves.toMatchObject({ account: { id: acc.id } });
  });

  it("reads MAX_ACCOUNTS with one school per server by default", () => {
    const saved = process.env.MAX_ACCOUNTS;
    delete process.env.MAX_ACCOUNTS;
    expect(maxAccountsFromEnv()).toBe(1);
    process.env.MAX_ACCOUNTS = "0";
    expect(maxAccountsFromEnv()).toBe(0);
    process.env.MAX_ACCOUNTS = "abc";
    expect(maxAccountsFromEnv()).toBe(1);
    if (saved === undefined) delete process.env.MAX_ACCOUNTS;
    else process.env.MAX_ACCOUNTS = saved;
  });
});

describe("password recovery on the server", () => {
  it("sets a new password that the login and the app both accept", async () => {
    const { account } = await schoolLogin(db, { username: "admin", password: "admin-pass" }, { claim: true });
    const before = await userRecord("admin", "forgotten-pass", {}, 1000);
    await pushChanges(db, account.id, [before]);

    const change = await resetUserPassword(db, account.id, "ADMIN", "fresh-pass", 500);
    expect(change).not.toBeNull();
    // Newer than the stored record even when the server clock is behind, so it wins the sync.
    expect(change!.updatedAt).toBe(1001);
    expect(change!.data).toMatchObject({ username: "admin", role: "admin", active: true });
    expect(change!.data.passwordHash).toBe(await appHash("fresh-pass", String(change!.data.salt)));

    await pushChanges(db, account.id, [{ tbl: "users", id: change!.id, updatedAt: change!.updatedAt, deleted: false, data: change!.data }]);
    await expect(schoolLogin(db, { username: "admin", password: "fresh-pass" })).resolves.toMatchObject({ account: { id: account.id } });
    await expect(schoolLogin(db, { username: "admin", password: "forgotten-pass" })).rejects.toMatchObject({ status: 401 });
    expect(await resetUserPassword(db, account.id, "nobody", "fresh-pass")).toBeNull();
    await expect(resetUserPassword(db, account.id, "admin", "short")).rejects.toMatchObject({ status: 400 });
  });

  it("accepts only fresh requests signed with the server's secret", () => {
    const now = Date.now();
    expect(() => verifyRecoverySignature("admin", now, recoverySignature("Admin", now), now)).not.toThrow();
    expect(() => verifyRecoverySignature("admin", now, recoverySignature("admin", now) + "x", now)).toThrow(AuthError);
    expect(() => verifyRecoverySignature("other", now, recoverySignature("admin", now), now)).toThrow(AuthError);
    expect(() => verifyRecoverySignature("admin", now - 10 * 60_000, recoverySignature("admin", now - 10 * 60_000), now)).toThrow(AuthError);
  });
});

describe("self-hosted secret", () => {
  const dir = mkdtempSync(join(tmpdir(), "sm-secret-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("creates one secret in the data folder and keeps using it", () => {
    const saved = { secret: process.env.AUTH_SECRET, dir: process.env.DATA_DIR };
    delete process.env.AUTH_SECRET;
    process.env.DATA_DIR = dir;
    try {
      const a = secret();
      expect(a.length).toBeGreaterThanOrEqual(40);
      expect(secret()).toBe(a);
      expect(readFileSync(join(dir, "auth-secret"), "utf8").trim()).toBe(a);
    } finally {
      process.env.AUTH_SECRET = saved.secret;
      if (saved.dir === undefined) delete process.env.DATA_DIR;
      else process.env.DATA_DIR = saved.dir;
    }
  });
});
