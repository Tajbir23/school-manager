import { BUILD_TARGET, DEFAULT_API_URL } from "@/lib/constants";
import { deleteMeta, getDb, getMeta, setMeta, syncTables } from "./db";

export interface CloudAccount {
  token: string;
  accountId: string;
  email: string;
  schoolName: string;
  apiUrl: string;
  connectedAt: number;
}

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
  get isNetwork() {
    return this.status === 0;
  }
}

const NETWORK_MESSAGE = "ইন্টারনেট সংযোগ নেই বা সার্ভারে পৌঁছানো যাচ্ছে না";

/** Base URL of the cloud server. The website talks to itself; the apps use the configured URL. */
export async function getApiUrl(): Promise<string> {
  const custom = await getMeta<string>("apiUrl", "");
  if (custom) return custom.replace(/\/+$/, "");
  if (BUILD_TARGET === "web") return typeof window !== "undefined" ? window.location.origin : "";
  return DEFAULT_API_URL;
}

export async function setApiUrl(url: string): Promise<void> {
  const clean = url.trim().replace(/\/+$/, "");
  if (clean && !/^https?:\/\/[^\s]+$/i.test(clean)) throw new ApiError("সঠিক URL দিন (https://...)", 400);
  // The built-in address is not stored, so a later build that changes it takes effect.
  if (clean && clean !== DEFAULT_API_URL) await setMeta("apiUrl", clean);
  else await deleteMeta("apiUrl");
}

export async function apiRequest<T>(baseUrl: string, path: string, init: { method?: string; body?: unknown; token?: string; timeoutMs?: number } = {}): Promise<T> {
  if (!baseUrl) throw new ApiError("ক্লাউড সার্ভারের ঠিকানা সেট করা নেই (সেটিংস দেখুন)", 400);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), init.timeoutMs ?? 45_000);
  let res: Response;
  try {
    res = await fetch(`${baseUrl}${path}`, {
      method: init.method ?? "GET",
      headers: {
        ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      signal: controller.signal,
      cache: "no-store",
    });
  } catch {
    throw new ApiError(NETWORK_MESSAGE, 0);
  } finally {
    clearTimeout(timer);
  }
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    const msg = data && typeof data === "object" && "error" in data ? String((data as { error: unknown }).error) : `সার্ভার ত্রুটি (${res.status})`;
    throw new ApiError(msg, res.status);
  }
  if (data === null) throw new ApiError("সার্ভার থেকে সঠিক উত্তর আসেনি", res.status || 500);
  return data as T;
}

export async function getCloud(): Promise<CloudAccount | null> {
  return getMeta<CloudAccount | null>("cloud", null);
}

interface AuthResponse {
  token: string;
  account: { id: string; email: string; schoolName: string };
}

async function connect(path: string, body: Record<string, string>): Promise<CloudAccount> {
  const apiUrl = await getApiUrl();
  const res = await apiRequest<AuthResponse>(apiUrl, path, { method: "POST", body });
  const prev = await getCloud();
  if (prev && prev.accountId !== res.account.id) await resetSyncState();
  const account: CloudAccount = {
    token: res.token,
    accountId: res.account.id,
    email: res.account.email,
    schoolName: res.account.schoolName,
    apiUrl,
    connectedAt: Date.now(),
  };
  await setMeta("cloud", account);
  return account;
}

export function cloudRegister(email: string, password: string, schoolName: string) {
  return connect("/api/auth/register", { email, password, schoolName });
}

export function cloudLogin(email: string, password: string) {
  return connect("/api/auth/login", { email, password });
}

export async function cloudChangePassword(currentPassword: string, newPassword: string) {
  const cloud = await getCloud();
  if (!cloud) throw new ApiError("ক্লাউড সংযুক্ত নেই", 400);
  await apiRequest(cloud.apiUrl, "/api/auth/password", { method: "POST", token: cloud.token, body: { currentPassword, newPassword } });
}

/** Marks everything as unsent and forgets the pull cursor (used when the account changes). */
export async function resetSyncState(): Promise<void> {
  const db = getDb();
  const tables = syncTables(db);
  await db.transaction("rw", [...tables, db.meta], async () => {
    for (const t of tables) await t.toCollection().modify({ dirty: 1 });
    await db.meta.delete("cursor");
    await db.meta.delete("lastSync");
  });
}

export async function cloudDisconnect(): Promise<void> {
  await deleteMeta("cloud");
  await resetSyncState();
}
