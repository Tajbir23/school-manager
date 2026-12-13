import { describe, expect, it, vi } from "vitest";

// http.ts guards against being bundled into the browser; that guard does not apply in tests.
vi.mock("server-only", () => ({}));
import { AuthError } from "@/server/auth";
import { limitLoginAttempts } from "@/server/http";

const wrong = () => Promise.reject(new AuthError("ইউজারনেম বা পাসওয়ার্ড ভুল", 401));
const right = () => Promise.resolve("ok");

function req(headers: Record<string, string>) {
  return new Request("http://localhost/api/auth/school", { method: "POST", headers });
}

async function status(r: Request, attempt: () => Promise<string>) {
  try {
    await limitLoginAttempts(r, attempt);
    return 200;
  } catch (err) {
    return err instanceof AuthError ? err.status : 500;
  }
}

describe("login attempt limit", () => {
  it("locks an address after 20 wrong passwords, even for the right one", async () => {
    const from = () => req({ "x-real-ip": "203.0.113.5" });
    for (let i = 0; i < 20; i++) expect(await status(from(), wrong)).toBe(401);
    expect(await status(from(), wrong)).toBe(429);
    expect(await status(from(), right)).toBe(429);
    // Other addresses are not affected.
    expect(await status(req({ "x-real-ip": "203.0.113.6" }), right)).toBe(200);
  });

  it("a correct login clears earlier mistakes", async () => {
    const from = () => req({ "x-real-ip": "203.0.113.7" });
    for (let i = 0; i < 19; i++) await status(from(), wrong);
    expect(await status(from(), right)).toBe(200);
    for (let i = 0; i < 19; i++) expect(await status(from(), wrong)).toBe(401);
  });

  it("cannot be dodged by faking X-Forwarded-For", async () => {
    // Behind nginx without X-Real-IP, the last entry is the address nginx saw; earlier ones come from the client.
    for (let i = 0; i < 20; i++) await status(req({ "x-forwarded-for": `10.0.0.${i}, 198.51.100.9` }), wrong);
    expect(await status(req({ "x-forwarded-for": "10.9.9.9, 198.51.100.9" }), right)).toBe(429);
    // With X-Real-IP set by the proxy, a forged X-Forwarded-For is ignored.
    for (let i = 0; i < 20; i++) await status(req({ "x-real-ip": "198.51.100.10", "x-forwarded-for": `10.1.0.${i}` }), wrong);
    expect(await status(req({ "x-real-ip": "198.51.100.10", "x-forwarded-for": "10.1.9.9" }), right)).toBe(429);
  });
});
