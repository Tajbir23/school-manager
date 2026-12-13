import { loginAccount, signToken } from "@/server/auth";
import { getDb } from "@/server/db";
import { handle, json, limitLoginAttempts, preflight, readJson } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const OPTIONS = preflight;

export const POST = handle(async (req) => {
  const body = await readJson(req);
  const db = await getDb();
  const account = await limitLoginAttempts(req, () => loginAccount(db, body as { email: unknown; password: unknown }));
  return json({ token: signToken(account.id), account });
});
