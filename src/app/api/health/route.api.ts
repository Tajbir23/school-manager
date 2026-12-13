import { getDb } from "@/server/db";
import { json, preflight } from "@/server/http";
import { APP_VERSION } from "@/lib/constants";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const OPTIONS = preflight;

export async function GET() {
  let database = false;
  try {
    const db = await getDb();
    await db.query("SELECT 1");
    database = true;
  } catch {
    database = false;
  }
  return json({ ok: true, version: APP_VERSION, database, serverTime: Date.now() });
}
