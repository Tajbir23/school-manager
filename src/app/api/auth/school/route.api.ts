import { maxAccountsFromEnv, schoolLogin, signToken } from "@/server/auth";
import { getDb } from "@/server/db";
import { handle, json, limitLoginAttempts, preflight, readJson } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const OPTIONS = preflight;

/**
 * Connects a device with the school's own username and password (the same login as the app).
 * `claim: true` lets the first login on an empty server connect it to that school.
 */
export const POST = handle(async (req) => {
  const body = await readJson(req);
  const db = await getDb();
  const { account, created } = await limitLoginAttempts(req, () =>
    schoolLogin(db, { username: body.username, password: body.password, schoolName: body.schoolName }, { claim: body.claim === true, maxAccounts: maxAccountsFromEnv() }),
  );
  return json({ token: signToken(account.id), account, created }, created ? 201 : 200);
});
