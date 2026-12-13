import "fake-indexeddb/auto";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createDb, setDbForTests, setMeta, type SchoolDB } from "@/client/db";
import { all, get, remove, save } from "@/client/repo";
import { applyRemote, collectBatches, countPending, markPushed, SyncEngine } from "@/client/sync";
import { exportBackup, importBackup, parseBackup } from "@/client/backup";
import { cloudDisconnect } from "@/client/cloud";
import { createUser, login, findUser } from "@/client/auth";
import { setupSchool } from "@/client/seed";
import { migrate } from "@/server/schema";
import { pullChanges, pushChanges, validateChanges } from "@/server/sync";
import { pgliteDatabase } from "./helpers";

let n = 0;
function freshDb(): SchoolDB {
  const db = createDb(`test-${Date.now()}-${n++}`);
  setDbForTests(db);
  return db;
}

afterEach(() => setDbForTests(null));

describe("local repository", () => {
  beforeEach(() => {
    freshDb();
  });

  it("marks writes dirty with increasing timestamps and soft-deletes", async () => {
    const id = await save("notices", { title: "পরীক্ষার রুটিন", body: "", date: "2026-01-01", pinned: false });
    const first = await get("notices", id);
    expect(first).toMatchObject({ title: "পরীক্ষার রুটিন", dirty: 1, deleted: 0 });
    await save("notices", { id, title: "নতুন রুটিন" });
    const second = await get("notices", id);
    expect(second!.updatedAt).toBeGreaterThan(first!.updatedAt);
    expect(second!.body).toBe(""); // merged, not replaced
    await remove("notices", id);
    expect(await get("notices", id)).toBeUndefined();
    expect(await all("notices")).toHaveLength(0);
    expect(await countPending()).toBe(1); // the tombstone still has to sync
  });

  it("batches pending changes and clears dirty only when unchanged", async () => {
    const id = await save("notices", { title: "a" });
    const { batches } = await collectBatches();
    expect(batches).toHaveLength(1);
    expect(batches[0][0]).not.toHaveProperty("data.dirty");
    // edited while the push was in flight -> must stay dirty
    await save("notices", { id, title: "b" });
    await markPushed(batches[0]);
    expect(await countPending()).toBe(1);
    const again = await collectBatches();
    await markPushed(again.batches[0]);
    expect(await countPending()).toBe(0);
  });

  it("applies remote changes but keeps newer local edits", async () => {
    const id = await save("notices", { title: "local" });
    const local = await get("notices", id);
    await applyRemote([{ tbl: "notices", id, updatedAt: local!.updatedAt - 10, deleted: false, data: { title: "older remote" } }], 5);
    expect((await get("notices", id))!.title).toBe("local");
    await applyRemote([{ tbl: "notices", id, updatedAt: local!.updatedAt + 10, deleted: false, data: { title: "newer remote" } }], 6);
    expect(await get("notices", id)).toMatchObject({ title: "newer remote", dirty: 0 });
    await applyRemote([{ tbl: "notices", id, updatedAt: local!.updatedAt + 20, deleted: true, data: { title: "newer remote" } }], 7);
    expect(await get("notices", id)).toBeUndefined();
    await applyRemote([{ tbl: "hackers", id: "x", updatedAt: 1, deleted: false, data: {} }], 8);
  });
});

describe("local accounts", () => {
  beforeEach(() => {
    freshDb();
  });

  it("sets up a school and logs in offline", async () => {
    const adminId = await setupSchool({ schoolName: "আদর্শ উচ্চ বিদ্যালয়", eiin: "123456", address: "", phone: "", adminName: "প্রধান শিক্ষক", username: "Admin", password: "123456" });
    expect(adminId).toBe("user-admin");
    expect((await all("classes")).length).toBeGreaterThan(10);
    expect((await all("subjects")).length).toBeGreaterThan(40);
    expect((await all("feeHeads")).length).toBe(4);
    await expect(login("admin", "wrong")).rejects.toThrow();
    const user = await login(" ADMIN ", "123456");
    expect(user.role).toBe("admin");
    await expect(createUser({ username: "admin", name: "x", role: "teacher", password: "123456" })).rejects.toThrow();
    await expect(createUser({ username: "a b", name: "x", role: "teacher", password: "123456" })).rejects.toThrow();
    await createUser({ username: "teacher1", name: "শিক্ষক", role: "teacher", password: "abcdef" });
    expect((await findUser("teacher1"))?.role).toBe("teacher");
  });
});

describe("backup file", () => {
  it("exports and merges into another device", async () => {
    freshDb();
    const id = await save("students", { name: "করিম", classId: "c1" });
    await remove("students", id);
    await save("students", { name: "রহিম", classId: "c1" });
    const backup = parseBackup(JSON.stringify(await exportBackup()));
    expect(() => parseBackup("{}")).toThrow();
    expect(() => parseBackup("not json")).toThrow();

    freshDb();
    const r = await importBackup(backup);
    expect(r.added).toBe(2);
    expect((await all("students")).map((s) => s.name)).toEqual(["রহিম"]);
    expect(await countPending()).toBe(2);
    const again = await importBackup(backup);
    expect(again.skipped).toBe(2);
  });
});

describe("two devices syncing through the cloud", () => {
  const server = pgliteDatabase();
  const accountId = "acct-1";
  let offline = false;

  beforeAll(async () => {
    await migrate(server);
    await server.query(`INSERT INTO accounts (id, email, school_name, password_hash) VALUES ($1, 'x@y.z', 'S', 'x')`, [accountId]);
  });

  beforeEach(() => {
    offline = false;
    vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
      if (offline) throw new TypeError("Failed to fetch");
      const url = new URL(input);
      if (init?.headers && (init.headers as Record<string, string>).Authorization !== "Bearer good-token") {
        return new Response(JSON.stringify({ error: "অবৈধ টোকেন" }), { status: 401 });
      }
      if (url.pathname === "/api/sync" && init?.method === "POST") {
        const body = JSON.parse(String(init.body));
        await pushChanges(server, accountId, validateChanges(body.changes));
        return new Response(JSON.stringify({ ok: true, serverTime: Date.now() }), { status: 200 });
      }
      if (url.pathname === "/api/sync") {
        const res = await pullChanges(server, accountId, Number(url.searchParams.get("since")), Number(url.searchParams.get("limit")));
        return new Response(JSON.stringify({ ...res, serverTime: Date.now() }), { status: 200 });
      }
      return new Response("{}", { status: 404 });
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  async function device(): Promise<SchoolDB> {
    const db = freshDb();
    await setMeta("cloud", { token: "good-token", accountId, email: "x@y.z", schoolName: "S", apiUrl: "http://cloud.test", connectedAt: 1 });
    return db;
  }

  async function sync(db: SchoolDB) {
    setDbForTests(db);
    await new SyncEngine().syncNow();
  }

  it("works offline, then backs up and merges both ways when online", async () => {
    const pc = await device();
    const phone = await device();

    // PC works offline
    setDbForTests(pc);
    offline = true;
    const sid = await save("students", { name: "আয়েশা", classId: "c6", roll: 1 });
    const engine = new SyncEngine();
    await expect(engine.syncNow()).rejects.toThrow();
    expect(engine.state.status).toBe("offline");
    expect(engine.state.pending).toBe(1);
    engine.stop();

    // internet returns
    offline = false;
    await sync(pc);
    setDbForTests(pc);
    expect(await countPending()).toBe(0);

    // phone receives it, edits it, adds a payment
    await sync(phone);
    setDbForTests(phone);
    expect((await get("students", sid))?.name).toBe("আয়েশা");
    await save("students", { id: sid, roll: 7 });
    await save("payments", { studentId: sid, total: 500, items: [], date: "2026-01-05" });
    await sync(phone);

    // PC deletes a notice meanwhile and gets the phone's changes
    setDbForTests(pc);
    const nid = await save("notices", { title: "ছুটি" });
    await sync(pc);
    setDbForTests(pc);
    expect((await get("students", sid))?.roll).toBe(7);
    expect(await all("payments")).toHaveLength(1);
    await remove("notices", nid);
    await sync(pc);

    await sync(phone);
    setDbForTests(phone);
    expect(await get("notices", nid)).toBeUndefined();
    expect(await countPending()).toBe(0);
  });

  it("stops retrying on an invalid token and resets on disconnect", async () => {
    const db = await device();
    await setMeta("cloud", { token: "bad", accountId, email: "x@y.z", schoolName: "S", apiUrl: "http://cloud.test", connectedAt: 1 });
    await save("notices", { title: "x" });
    const engine = new SyncEngine();
    await expect(engine.syncNow()).rejects.toThrow();
    expect(engine.state.status).toBe("auth");
    engine.stop();
    setDbForTests(db);
    await cloudDisconnect();
    const e2 = new SyncEngine();
    await e2.syncNow();
    expect(e2.state.status).toBe("disabled");
    e2.stop();
  });
});
