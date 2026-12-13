import { APP_VERSION, GITHUB_REPO } from "@/lib/constants";

/** -1 / 0 / 1 for "1.2.3" style versions (a leading "v" is ignored). */
export function compareVersions(a: string, b: string): number {
  const pa = a.replace(/^v/i, "").split(/[.+-]/).slice(0, 3).map((x) => parseInt(x, 10) || 0);
  const pb = b.replace(/^v/i, "").split(/[.+-]/).slice(0, 3).map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d > 0 ? 1 : -1;
  }
  return 0;
}

export interface ReleaseAsset {
  name: string;
  browser_download_url: string;
  size: number;
}

export interface ReleaseInfo {
  tag_name: string;
  name: string;
  body: string;
  published_at: string;
  html_url: string;
  assets: ReleaseAsset[];
}

export async function fetchLatestRelease(repo = GITHUB_REPO): Promise<ReleaseInfo | null> {
  if (!repo) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
      headers: { Accept: "application/vnd.github+json" },
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as ReleaseInfo;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export interface AndroidUpdate {
  version: string;
  url: string;
  notes: string;
  size: number;
}

/** Newer APK on GitHub Releases, or null. */
export async function checkAndroidUpdate(): Promise<AndroidUpdate | null> {
  const rel = await fetchLatestRelease();
  if (!rel?.tag_name) return null;
  const version = rel.tag_name.replace(/^v/i, "");
  if (compareVersions(version, APP_VERSION) <= 0) return null;
  const apk = rel.assets?.find((a) => a.name.toLowerCase().endsWith(".apk"));
  if (!apk) return null;
  return { version, url: apk.browser_download_url, notes: rel.body ?? "", size: apk.size };
}
