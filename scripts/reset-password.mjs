#!/usr/bin/env node
/**
 * Gives a school user a new password when nobody can log in (e.g. the only admin forgot it).
 * Run it on the computer/VPS where the school's server runs, while the server is running:
 *
 *   npm run reset-password -- admin
 *   npm run reset-password -- admin --url http://localhost:3000
 *
 * The request is signed with the server's own secret (AUTH_SECRET, or .data/auth-secret), so only
 * someone with access to the server can do this. The new password reaches every connected device
 * through the normal sync.
 */
import { createHmac } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import readline from "node:readline";

const root = process.cwd();
const args = process.argv.slice(2);
const urlFlag = args.indexOf("--url");
const baseUrl = (urlFlag >= 0 ? args[urlFlag + 1] : `http://localhost:${process.env.PORT || 3000}`).replace(/\/+$/, "");
const username = args.filter((a, i) => !a.startsWith("--") && args[i - 1] !== "--url")[0]?.trim().toLowerCase().replace(/\s+/g, "");

class Stop extends Error {}

/** Stops with a message. Exits normally (no process.exit) so open handles close cleanly on Windows. */
function fail(message) {
  throw new Stop(message);
}

/** AUTH_SECRET from the environment or .env files, else the one the server generated. */
function serverSecret() {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET;
  for (const file of [".env.production.local", ".env.local", ".env.production", ".env"]) {
    const path = join(root, file);
    if (!existsSync(path)) continue;
    const m = /^\s*AUTH_SECRET\s*=\s*"?([^"\r\n]+)"?/m.exec(readFileSync(path, "utf8"));
    if (m) return m[1].trim();
  }
  const generated = join(process.env.DATA_DIR || join(root, ".data"), "auth-secret");
  if (existsSync(generated)) return readFileSync(generated, "utf8").trim();
  fail("সার্ভারের secret পাওয়া যায়নি। প্রজেক্ট ফোল্ডার থেকে, সার্ভারের কম্পিউটারেই চালান।");
}

// One reader for every question, so answers piped in on separate lines are all read.
const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: !!process.stdin.isTTY });
const lines = rl[Symbol.asyncIterator]();
let hiding = false;
// While a password is typed, show * instead of the characters.
rl._writeToOutput = (s) => rl.output.write(hiding ? s.replace(/[^\r\n]/g, "*") : s);

async function ask(question, hidden) {
  process.stdout.write(question);
  hiding = hidden;
  const { value, done } = await lines.next();
  hiding = false;
  if (hidden || !process.stdin.isTTY) process.stdout.write("\n");
  if (done) fail("ইনপুট পাওয়া যায়নি");
  return value;
}

async function main() {
  if (!username) fail("ইউজারনেম দিন, যেমন: npm run reset-password -- admin");
  const secret = serverSecret();
  const password = await ask(`${username}-এর নতুন পাসওয়ার্ড: `, true);
  if (password.length < 6) fail("পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে");
  if ((await ask("আবার লিখুন: ", true)) !== password) fail("দুইটি পাসওয়ার্ড মেলেনি");

  const timestamp = Date.now();
  const signature = createHmac("sha256", secret).update(`reset-password\n${username}\n${timestamp}`).digest("base64url");
  let res;
  try {
    res = await fetch(`${baseUrl}/api/admin/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password, timestamp, signature }),
    });
  } catch {
    fail(`সার্ভারে পৌঁছানো যায়নি (${baseUrl})। সার্ভার চালু আছে কিনা দেখুন, অথবা --url দিয়ে ঠিকানা দিন।`);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) fail(body.error || `সার্ভার ত্রুটি (${res.status})`);
  console.log(`✓ ${username}-এর পাসওয়ার্ড বদলানো হয়েছে। সার্ভারে যুক্ত ডিভাইসে কিছুক্ষণের মধ্যে চলে আসবে, তারপর নতুন পাসওয়ার্ডে লগইন করুন।`);
}

try {
  await main();
} catch (err) {
  console.error(`✗ ${err instanceof Stop ? err.message : err}`);
  process.exitCode = 1;
} finally {
  rl.close();
}
