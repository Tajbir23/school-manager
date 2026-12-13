import "server-only";
import { GITHUB_REPO } from "@/lib/constants";

export interface Asset {
  name: string;
  size: number;
  url: string;
  downloads: number;
}

export interface Release {
  version: string;
  name: string;
  publishedAt: string;
  notes: string;
  htmlUrl: string;
  assets: Asset[];
}

/** Latest GitHub release (cached for 5 minutes on the server). */
export async function getLatestRelease(): Promise<Release | null> {
  const repo = GITHUB_REPO;
  if (!repo) return null;
  try {
    const res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
      headers: {
        Accept: "application/vnd.github+json",
        ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
      },
      next: { revalidate: 300 },
    });
    if (!res.ok) return null;
    const r = (await res.json()) as {
      tag_name: string;
      name: string;
      published_at: string;
      body: string | null;
      html_url: string;
      assets: { name: string; size: number; browser_download_url: string; download_count: number }[];
    };
    return {
      version: r.tag_name.replace(/^v/i, ""),
      name: r.name,
      publishedAt: r.published_at,
      notes: r.body ?? "",
      htmlUrl: r.html_url,
      assets: (r.assets ?? []).map((a) => ({ name: a.name, size: a.size, url: a.browser_download_url, downloads: a.download_count })),
    };
  } catch {
    return null;
  }
}

export function pickAsset(release: Release | null, test: (name: string) => boolean): Asset | undefined {
  return release?.assets.find((a) => test(a.name.toLowerCase()));
}
