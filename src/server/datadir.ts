import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Folder where a self-hosted server (VPS, or `npm run dev` on a PC) keeps its built-in database
 * and generated secret. Back it up to back up the whole server. Not used when hosting on Vercel.
 */
export function dataDir(): string {
  return process.env.DATA_DIR?.trim() || join(/*turbopackIgnore: true*/ process.cwd(), ".data");
}

/** Serverless hosts have no lasting disk: data and secrets must come from the environment there. */
export function isServerless(): boolean {
  return !!process.env.VERCEL;
}

/** Reads a secret kept in the data folder, creating a random one the first time. */
export function persistentSecret(name: string): string {
  const file = join(/*turbopackIgnore: true*/ dataDir(), name);
  try {
    return readFileSync(/*turbopackIgnore: true*/ file, "utf8").trim();
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
  }
  mkdirSync(/*turbopackIgnore: true*/ dataDir(), { recursive: true });
  const value = randomBytes(32).toString("base64url");
  try {
    writeFileSync(/*turbopackIgnore: true*/ file, `${value}\n`, { flag: "wx", mode: 0o600 });
    return value;
  } catch (err) {
    // Another request created it at the same moment: use that one.
    if ((err as NodeJS.ErrnoException).code === "EEXIST") return readFileSync(/*turbopackIgnore: true*/ file, "utf8").trim();
    throw err;
  }
}
