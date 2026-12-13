import { bearer, getAccount, verifyToken } from "@/server/auth";
import { getDb } from "@/server/db";
import { handle, json, preflight, readJson } from "@/server/http";
import { pullChanges, pushChanges, validateChanges } from "@/server/sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export const OPTIONS = preflight;

/** Push local changes. */
export const POST = handle(async (req) => {
  const accountId = verifyToken(bearer(req));
  const body = await readJson(req);
  const serverNow = Date.now();
  const changes = validateChanges(body.changes, serverNow);
  const db = await getDb();
  await getAccount(db, accountId);
  const written = await pushChanges(db, accountId, changes);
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
