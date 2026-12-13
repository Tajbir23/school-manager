import { cloudSchoolLogin, getApiUrl, getCloud } from "./cloud";
import { getSyncEngine } from "./sync";

export type AutoConnectResult = "connected" | "already" | "no-server" | "failed";

/**
 * Connects this device to the school's server with the username and password just used to log in
 * (or to set up the school), so data reaches the server and the website with no separate step.
 * The first login on an empty server connects it to this school. Never throws: without a server
 * address, internet or an accepted login the app simply keeps working locally.
 */
export async function autoConnect(username: string, password: string, schoolName = ""): Promise<AutoConnectResult> {
  try {
    if (!(await getApiUrl())) return "no-server";
    // Already connected and the server still accepts this device.
    if ((await getCloud()) && getSyncEngine().state.status !== "auth") return "already";
    await cloudSchoolLogin(username, password, { claim: true, schoolName });
    void getSyncEngine()
      .syncNow()
      .catch(() => undefined);
    return "connected";
  } catch {
    return "failed";
  }
}
