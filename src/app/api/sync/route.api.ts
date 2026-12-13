import { revalidateTag } from "next/cache";
import { SITE_TAG } from "@/site/data";
import { bearer, getAccount, verifyToken } from "@/server/auth";
import { getDb } from "@/server/db";
import { handle, json, preflight, readJson } from "@/server/http";
import { pullChanges, pushChanges, validateChanges } from "@/server/sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export const OPTIONS = preflight;

/** Tables the public website reads (marks are read live by the result lookup). */
const WEBSITE_TABLES = new Set(["school", "notices", "staff", "exams", "classes", "students", "posts", "postImages"]);

/** Push local changes. */
export const POST = handle(async (req) => {
  const accountId = verifyToken(bearer(req));
  const body = await readJson(req);
  const serverNow = Date.now();
  const changes = validateChanges(body.changes, serverNow);
  const db = await getDb();
  await getAccount(db, accountId);
  const written = await pushChanges(db, accountId, changes);
  // Show the new content on the next website visit instead of after the cache expires.
  if (written > 0 && changes.some((c) => WEBSITE_TABLES.has(c.tbl))) revalidateTag(SITE_TAG, { expire: 0 });
  return json({ ok: true, received: changes.length, written, serverTime: Date.now() });
});

/** Pull remote changes after a cursor. */
export const GET = handle(async (req) => {
  const accountId = verifyToken(bearer(req));
  const url = new URL(req.url);
  const since = Number(url.searchParams.get("since") ?? 0);
  const limit = Number(url.searchParams.get("limit") ?? 0);
  const db = await getDb();
  await getAccount(db, accountId);
  const result = await pullChanges(db, accountId, since, limit);
  return json({ ...result, serverTime: Date.now() });
});
