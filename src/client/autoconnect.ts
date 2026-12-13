import { findUser, verifyPassword } from "./auth";
import { cloudSchoolLogin, getApiUrl, getCloud, type CloudAccount } from "./cloud";
import { getSyncEngine } from "./sync";

export type AutoConnectResult = "connected" | "already" | "no-server" | "failed";

/**
 * Connects this device to the school's server with the username and password just used to log in
 * (or to set up the school), so data reaches the server and the website with no separate step.
 * The first login on an empty server connects it to this school. Never throws: without a server
 * address, internet or an accepted login the app simply keeps working locally.
 */
export function autoConnect(username: string, password: string, schoolName = ""): Promise<AutoConnectResult> {
  const attempt = connectNow(username, password, schoolName);
  inFlight = attempt;
  return attempt;
}

let inFlight: Promise<AutoConnectResult> | null = null;

/** Resolves once a connection started at login or setup has finished (at once if none is running). */
export async function autoConnectSettled(): Promise<void> {
  await inFlight;
}

async function connectNow(username: string, password: string, schoolName: string): Promise<AutoConnectResult> {
  try {
    if (!(await getApiUrl())) return "no-server";
    // Already connected and the server still accepts this device.
    if ((await getCloud()) && getSyncEngine().state.status !== "auth") return "already";
    await connectDevice(username, password, schoolName);
    return "connected";
  } catch {
    return "failed";
  }
}

/**
 * Connects this device with a username and password typed on it, then starts syncing. Only a password
 * this device itself accepts may claim an empty server, because such a server has nothing to check it
 * against yet. Any other password (say one changed on another device) is left to the server to judge.
 */
export async function connectDevice(username: string, password: string, schoolName: string): Promise<CloudAccount> {
  const local = await findUser(username);
  const knownHere = !!local && local.active && (await verifyPassword(local, password));
  const account = await cloudSchoolLogin(username, password, { claim: knownHere, schoolName });
  void getSyncEngine()
    .syncNow()
    .catch(() => undefined);
  return account;
}
