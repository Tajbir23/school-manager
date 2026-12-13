import { bearer, getAccount, verifyToken } from "@/server/auth";
import { getDb } from "@/server/db";
import { handle, json, preflight } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const OPTIONS = preflight;

export const GET = handle(async (req) => {
  const accountId = verifyToken(bearer(req));
  const db = await getDb();
  return json({ account: await getAccount(db, accountId), serverTime: Date.now() });
});
