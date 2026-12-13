import { registerAccount, signToken } from "@/server/auth";
import { getDb } from "@/server/db";
import { handle, json, preflight, readJson } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const OPTIONS = preflight;

export const POST = handle(async (req) => {
  const body = await readJson(req);
  const db = await getDb();
  const account = await registerAccount(db, body as { email: unknown; password: unknown; schoolName: unknown }, { maxAccounts: Number(process.env.MAX_ACCOUNTS) || 0 });
  return json({ token: signToken(account.id), account }, 201);
});
