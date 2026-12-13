import "server-only";
import { AuthError } from "./auth";
import { ServerConfigError } from "./db";
import { SyncInputError } from "./sync";

export const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Max-Age": "86400",
};

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...CORS_HEADERS },
  });
}

export function preflight(): Response {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

const MAX_BODY = 5 * 1024 * 1024;

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > MAX_BODY) throw new SyncInputError("request too large");
  const text = await req.text();
  if (text.length > MAX_BODY) throw new SyncInputError("request too large");
  try {
    const v = JSON.parse(text);
    if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error();
    return v as Record<string, unknown>;
  } catch {
    throw new SyncInputError("invalid JSON body");
  }
}

/** Wraps a route handler: converts known errors into JSON responses. */
export function handle(fn: (req: Request) => Promise<Response>) {
  return async (req: Request): Promise<Response> => {
    try {
      return await fn(req);
    } catch (err) {
      if (err instanceof AuthError) return json({ error: err.message }, err.status);
      if (err instanceof SyncInputError) return json({ error: err.message }, 400);
      if (err instanceof ServerConfigError) return json({ error: `সার্ভার কনফিগার করা হয়নি: ${err.message}` }, 503);
      console.error("[api]", err);
      return json({ error: "সার্ভারে সমস্যা হয়েছে, পরে আবার চেষ্টা করুন" }, 500);
    }
  };
}
