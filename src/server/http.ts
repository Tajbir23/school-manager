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

/* ---------------------- Wrong-password attempts per address ---------------------- */

const FAIL_WINDOW_MS = 10 * 60_000;
const MAX_FAILURES = 20;
const failures = new Map<string, { count: number; until: number }>();

/**
 * The caller's address as the nearest proxy saw it. X-Real-IP is set by nginx (and Vercel) and cannot be
 * forged through it; in X-Forwarded-For only the last entry was added by the proxy, the rest come from the client.
 */
function clientAddress(req: Request): string {
  return req.headers.get("x-real-ip")?.trim() || req.headers.get("x-forwarded-for")?.split(",").pop()?.trim() || "local";
}

/**
 * Runs a login attempt, refusing an address after too many wrong passwords in a short time so
 * passwords cannot be guessed endlessly.
 */
export async function limitLoginAttempts<T>(req: Request, attempt: () => Promise<T>): Promise<T> {
  const key = clientAddress(req);
  const now = Date.now();
  const entry = failures.get(key);
  if (entry && entry.until > now && entry.count >= MAX_FAILURES) throw new AuthError("অনেকবার ভুল পাসওয়ার্ড দেওয়া হয়েছে — ১০ মিনিট পর আবার চেষ্টা করুন", 429);
  try {
    const result = await attempt();
    failures.delete(key);
    return result;
  } catch (err) {
    if (err instanceof AuthError && err.status === 401) {
      const live = entry && entry.until > now ? entry : { count: 0, until: now + FAIL_WINDOW_MS };
      live.count++;
      failures.set(key, live);
      if (failures.size > 10_000) for (const [k, v] of failures) if (v.until <= now) failures.delete(k);
    }
    throw err;
  }
}
