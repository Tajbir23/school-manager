import type { NextConfig } from "next";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const read = (file: string) => JSON.parse(readFileSync(join(process.cwd(), file), "utf8"));
const { version } = read("package.json") as { version: string };
const school = read("school/config.json") as { githubRepo?: string; apiUrl?: string };

// BUILD_TARGET=app  -> static export used by the Android (Capacitor) and Desktop (Electron) apps.
// default           -> full website (school site + web app + cloud sync API).
const isApp = process.env.BUILD_TARGET === "app";

// Repository whose GitHub Releases deliver updates: explicit env, then GitHub Actions, then Vercel, then school/config.json.
const vercelRepo = process.env.VERCEL_GIT_REPO_OWNER && process.env.VERCEL_GIT_REPO_SLUG ? `${process.env.VERCEL_GIT_REPO_OWNER}/${process.env.VERCEL_GIT_REPO_SLUG}` : "";
const githubRepo = process.env.NEXT_PUBLIC_GITHUB_REPO || process.env.GITHUB_REPOSITORY || vercelRepo || school.githubRepo || "";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  output: isApp ? "export" : undefined,
  // With output "export" the static site is written to distDir.
  distDir: isApp ? "out" : ".next",
  // `*.web.tsx` pages and `*.api.ts` route handlers exist only on the website build.
  pageExtensions: isApp ? ["tsx", "ts"] : ["tsx", "ts", "web.tsx", "api.ts"],
  images: { unoptimized: true },
  // The built-in database of `npm run dev` loads its WASM files from node_modules at runtime.
  serverExternalPackages: ["@electric-sql/pglite"],
  // Dev server only: lets a phone on the same Wi-Fi or 127.0.0.1 open the dev site.
  allowedDevOrigins: ["127.0.0.1", "192.168.*.*", "10.*.*.*"],
  env: {
    NEXT_PUBLIC_APP_VERSION: version,
    NEXT_PUBLIC_TARGET: isApp ? "app" : "web",
    NEXT_PUBLIC_GITHUB_REPO: githubRepo,
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL || school.apiUrl || "",
  },
};

export default nextConfig;
