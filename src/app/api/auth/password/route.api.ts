import { bearer, changePassword, verifyToken } from "@/server/auth";
import { getDb } from "@/server/db";
import { handle, json, preflight, readJson } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const OPTIONS = preflight;

export const POST = handle(async (req) => {
  const accountId = verifyToken(bearer(req));
  const body = await readJson(req);
  const db = await getDb();
  await changePassword(db, accountId, body.currentPassword, body.newPassword);
  return json({ ok: true });
});
