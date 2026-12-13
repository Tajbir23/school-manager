import { beforeAll, describe, expect, it } from "vitest";
import { AuthError, getAccount, loginAccount, registerAccount, signToken, verifyToken } from "@/server/auth";
import { migrate } from "@/server/schema";
import { pullChanges, pushChanges, SyncInputError, validateChanges } from "@/server/sync";
import { pgliteDatabase } from "./helpers";

process.env.AUTH_SECRET = "test-secret-that-is-long-enough-123";
const db = pgliteDatabase();

beforeAll(async () => {
  await migrate(db);
  await migrate(db); // idempotent
});

describe("accounts", () => {
  it("registers, rejects duplicates and logs in", async () => {
    const acc = await registerAccount(db, { email: " Head@School.BD ", password: "secret-pass", schoolName: "আদর্শ বিদ্যালয়" });
    expect(acc.email).toBe("head@school.bd");
    await expect(registerAccount(db, { email: "head@school.bd", password: "another-pass", schoolName: "x" })).rejects.toMatchObject({ status: 409 });
    await expect(loginAccount(db, { email: "head@school.bd", password: "wrong-pass" })).rejects.toBeInstanceOf(AuthError);
    const again = await loginAccount(db, { email: "HEAD@school.bd", password: "secret-pass" });
    expect(again.id).toBe(acc.id);
    expect((await getAccount(db, acc.id)).schoolName).toBe("আদর্শ বিদ্যালয়");
  });

  it("validates input", async () => {
    await expect(registerAccount(db, { email: "bad", password: "secret-pass", schoolName: "x" })).rejects.toMatchObject({ status: 400 });
    await expect(registerAccount(db, { email: "a@b.co", password: "short", schoolName: "x" })).rejects.toMatchObject({ status: 400 });
    await expect(registerAccount(db, { email: "a@b.co", password: "long-enough", schoolName: " " })).rejects.toMatchObject({ status: 400 });
  });

  it("caps the number of accounts when maxAccounts is set", async () => {
    const existing = Number((await db.query<{ n: string }>("SELECT count(*) AS n FROM accounts")).rows[0].n);
    await expect(registerAccount(db, { email: "second@school.bd", password: "secret-pass", schoolName: "x" }, { maxAccounts: existing })).rejects.toMatchObject({ status: 403 });
    await expect(registerAccount(db, { email: "head@school.bd", password: "secret-pass", schoolName: "x" }, { maxAccounts: existing })).rejects.toMatchObject({ status: 409 });
    const ok = await registerAccount(db, { email: "second@school.bd", password: "secret-pass", schoolName: "x" }, { maxAccounts: existing + 1 });
    expect(ok.email).toBe("second@school.bd");
  });

  it("signs and verifies tokens", () => {
    const token = signToken("acc-1", 1000);
    expect(verifyToken(token, 1001)).toBe("acc-1");
    expect(() => verifyToken(token + "x", 1001)).toThrow(AuthError);
    expect(() => verifyToken(token.replace("sm1.", "sm1.e30"), 1001)).toThrow(AuthError);
    expect(() => verifyToken(token, 1000 + 401 * 24 * 3600)).toThrow(/মেয়াদ/);
    expect(() => verifyToken("garbage", 1)).toThrow(AuthError);
  });
});

describe("sync storage", () => {
  let a: string;
  let b: string;
  beforeAll(async () => {
    a = (await registerAccount(db, { email: "a@sync.test", password: "password-a", schoolName: "A" })).id;
    b = (await registerAccount(db, { email: "b@sync.test", password: "password-b", schoolName: "B" })).id;
  });

  it("validates and de-duplicates changes", () => {
    const now = 10_000_000;
    const changes = validateChanges(
      [
        { tbl: "students", id: "s1", updatedAt: 5, deleted: false, data: { name: "old", dirty: 1 } },
        { tbl: "students", id: "s1", updatedAt: 9, deleted: false, data: { name: "new" } },
        { tbl: "students", id: "s2", updatedAt: now * 10, deleted: 1, data: {} },
      ],
      now,
    );
    expect(changes).toHaveLength(2);
    expect(changes[0].data).toEqual({ name: "new" });
    expect(changes[1].updatedAt).toBe(now + 60_000); // future clock clamped
    expect(changes[1].deleted).toBe(true);
    expect(() => validateChanges([{ tbl: "evil", id: "x", updatedAt: 1, data: {} }])).toThrow(SyncInputError);
    expect(() => validateChanges([{ tbl: "students", id: "", updatedAt: 1, data: {} }])).toThrow(SyncInputError);
    expect(() => validateChanges([{ tbl: "students", id: "x", updatedAt: 1, data: [] }])).toThrow(SyncInputError);
    expect(() => validateChanges({})).toThrow(SyncInputError);
  });

  it("applies last-write-wins and pulls in order with a cursor", async () => {
    await pushChanges(db, a, [
      { tbl: "students", id: "s1", updatedAt: 100, deleted: false, data: { name: "রহিম" } },
      { tbl: "classes", id: "c1", updatedAt: 100, deleted: false, data: { name: "ষষ্ঠ" } },
    ]);
    // older write is ignored, newer wins
    expect(await pushChanges(db, a, [{ tbl: "students", id: "s1", updatedAt: 50, deleted: false, data: { name: "পুরনো" } }])).toBe(0);
    expect(await pushChanges(db, a, [{ tbl: "students", id: "s1", updatedAt: 200, deleted: false, data: { name: "রহিম উদ্দিন" } }])).toBe(1);

    const first = await pullChanges(db, a, 0, 500);
    expect(first.hasMore).toBe(false);
    const byId = Object.fromEntries(first.changes.map((c) => [c.id, c]));
    expect(byId.s1.data).toEqual({ name: "রহিম উদ্দিন" });
    expect(byId.s1.updatedAt).toBe(200);
    expect(typeof first.cursor).toBe("number");
    // the updated row moved to the end (new seq)
    expect(first.changes[first.changes.length - 1].id).toBe("s1");

    // nothing new after the cursor
    const none = await pullChanges(db, a, first.cursor, 500);
    expect(none.changes).toHaveLength(0);
    expect(none.cursor).toBe(first.cursor);

    // deletions travel as tombstones
    await pushChanges(db, a, [{ tbl: "classes", id: "c1", updatedAt: 300, deleted: true, data: { name: "ষষ্ঠ" } }]);
    const next = await pullChanges(db, a, first.cursor, 500);
    expect(next.changes).toEqual([{ tbl: "classes", id: "c1", updatedAt: 300, deleted: true, data: { name: "ষষ্ঠ" } }]);
  });

  it("pages large pulls", async () => {
    const many = Array.from({ length: 25 }, (_, i) => ({ tbl: "notices", id: `n${i}`, updatedAt: 1000 + i, deleted: false, data: { title: `#${i}` } }));
    await pushChanges(db, a, many);
    let cursor = 0;
    const seen = new Set<string>();
    for (let i = 0; i < 20; i++) {
      const page = await pullChanges(db, a, cursor, 10);
      page.changes.forEach((c) => seen.add(`${c.tbl}/${c.id}`));
      cursor = page.cursor;
      if (!page.hasMore) break;
    }
    for (let i = 0; i < 25; i++) expect(seen.has(`notices/n${i}`)).toBe(true);
  });

  it("ends a page early when the records are large (pictures)", async () => {
    const c = (await registerAccount(db, { email: "photos@school.bd", password: "secret-pass", schoolName: "ছবি" })).id;
    // Random text, so the database cannot compress it.
    const blob = (n: number) => Array.from({ length: n }, () => String.fromCharCode(65 + Math.floor(Math.random() * 26))).join("");
    await pushChanges(db, c, Array.from({ length: 5 }, (_, i) => ({ tbl: "postImages", id: `i${i}`, updatedAt: 1000 + i, deleted: false, data: { postId: "p1", data: blob(1000) } })));
    const first = await pullChanges(db, c, 0, 500, 2500);
    expect(first.changes.map((x) => x.id)).toEqual(["i0", "i1", "i2"]);
    expect(first.hasMore).toBe(true);
    const rest = await pullChanges(db, c, first.cursor, 500, 2500);
    expect(rest.changes.map((x) => x.id)).toEqual(["i3", "i4"]);
    expect(rest.hasMore).toBe(false);
    // A single record larger than the limit still comes through.
    await pushChanges(db, c, [{ tbl: "postImages", id: "big", updatedAt: 2000, deleted: false, data: { postId: "p1", data: blob(5000) } }]);
    const big = await pullChanges(db, c, rest.cursor, 500, 2500);
    expect(big.changes.map((x) => x.id)).toEqual(["big"]);
    expect((await pullChanges(db, c, big.cursor, 500, 2500)).changes).toHaveLength(0);
  });

  it("keeps accounts isolated", async () => {
    await pushChanges(db, b, [{ tbl: "students", id: "s1", updatedAt: 1, deleted: false, data: { name: "B school" } }]);
    const pa = await pullChanges(db, a, 0, 500);
    const pb = await pullChanges(db, b, 0, 500);
    expect(pa.changes.find((c) => c.id === "s1")?.data).toEqual({ name: "রহিম উদ্দিন" });
    expect(pb.changes).toHaveLength(1);
    expect(pb.changes[0].data).toEqual({ name: "B school" });
  });
});
