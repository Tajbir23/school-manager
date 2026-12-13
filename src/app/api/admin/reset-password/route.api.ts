import { AuthError, resetUserPassword, verifyRecoverySignature } from "@/server/auth";
import { getDb } from "@/server/db";
import { handle, json, readJson } from "@/server/http";
import { publicAccountId } from "@/server/public";
import { pushChanges } from "@/server/sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Used only by `npm run reset-password` on the server itself: the request is signed with the
 * server's secret, which nobody outside the server has.
 */
export const POST = handle(async (req) => {
  const body = await readJson(req);
  const username = typeof body.username === "string" ? body.username : "";
  const password = typeof body.password === "string" ? body.password : "";
  verifyRecoverySignature(username, Number(body.timestamp), body.signature);
  const db = await getDb();
  const accountId = await publicAccountId(db);
  if (!accountId) throw new AuthError("এই সার্ভারে এখনো কোনো স্কুলের ডাটা নেই", 404);
  const change = await resetUserPassword(db, accountId, username, password);
  if (!change) throw new AuthError("এই ইউজারনেম পাওয়া যায়নি", 404);
  await pushChanges(db, accountId, [{ tbl: "users", id: change.id, updatedAt: change.updatedAt, deleted: false, data: change.data }]);
  return json({ ok: true });
});
