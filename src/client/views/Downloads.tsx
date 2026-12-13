"use client";

import { useEffect, useState } from "react";
import { bnDateLong, bnDigits } from "@/lib/bn";
import { APP_VERSION, GITHUB_REPO } from "@/lib/constants";
import { getApiUrl } from "../cloud";
import { Icon } from "../icons";
import { openExternal, platformName } from "../platform";
import { Button, Card, Empty, Loading, PageHeader } from "../ui";
import { compareVersions, fetchLatestRelease, type ReleaseAsset, type ReleaseInfo } from "../updater";

function size(bytes: number) {
  return `${bnDigits((bytes / (1024 * 1024)).toFixed(1))} MB`;
}

const pick = (rel: ReleaseInfo, test: (name: string) => boolean) => rel.assets.find((a) => test(a.name.toLowerCase()));

function DownloadCard({ title, subtitle, asset, steps, current }: { title: string; subtitle: string; asset?: ReleaseAsset; steps: string[]; current?: boolean }) {
  return (
    <section className="card flex flex-col p-5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-lg">{title}</h2>
          <p className="text-sm text-muted">{subtitle}</p>
        </div>
        {current && <span className="badge bg-brand-100 text-brand-800">এই ডিভাইস</span>}
      </div>
      <ol className="mt-3 flex-1 list-decimal space-y-1 pl-5 text-sm text-muted">
        {steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
      {asset ? (
        <Button variant="primary" className="mt-4 !py-2" onClick={() => void openExternal(asset.browser_download_url)}>
          <Icon name="download" className="h-4 w-4" />
          ডাউনলোড ({size(asset.size)})
        </Button>
      ) : (
        <span className="btn btn-secondary mt-4 cursor-not-allowed opacity-60">এই সংস্করণে নেই</span>
      )}
    </section>
  );
}

export default function Downloads() {
  const [rel, setRel] = useState<ReleaseInfo | null | undefined>(undefined);
  const [attempt, setAttempt] = useState(0);
  const [webUrl, setWebUrl] = useState("");
  const platform = platformName();

  useEffect(() => {
    let alive = true;
    void fetchLatestRelease().then((r) => alive && setRel(r));
    return () => {
      alive = false;
    };
  }, [attempt]);

  useEffect(() => {
    void getApiUrl().then(setWebUrl);
  }, []);

  function load() {
    setRel(undefined);
    setAttempt((n) => n + 1);
  }

  const version = rel?.tag_name.replace(/^v/i, "") ?? "";
  const newer = rel && compareVersions(version, APP_VERSION) > 0;

  return (
    <div>
      <PageHeader
        title="সফটওয়্যার ডাউনলোড"
        subtitle="স্কুলের অন্য কম্পিউটার বা মোবাইলে এই সফটওয়্যার ইনস্টল করুন। একই ক্লাউড অ্যাকাউন্টে যুক্ত করলে সব ডিভাইসে একই ডাটা থাকবে।"
        actions={<Button onClick={load}>আবার দেখুন</Button>}
      />
      {!GITHUB_REPO ? (
        <Empty title="ডাউনলোডের ঠিকানা সেট করা নেই">school/config.json-এ githubRepo দিন, অথবা GitHub থেকে বিল্ড করুন।</Empty>
      ) : rel === undefined ? (
        <Loading label="সর্বশেষ সংস্করণ খোঁজা হচ্ছে…" />
      ) : rel === null ? (
        <Empty title="সর্বশেষ সংস্করণের তথ্য পাওয়া যায়নি">
          ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।{" "}
          <button className="text-brand-700 underline" onClick={() => void openExternal(`https://github.com/${GITHUB_REPO}/releases/latest`)}>
            GitHub-এ দেখুন
          </button>
        </Empty>
      ) : (
        <>
          <div className="card mb-4 flex flex-wrap items-center gap-x-6 gap-y-1 p-4 text-sm">
            <p>
              সর্বশেষ সংস্করণ: <b>{bnDigits(version)}</b>
              {rel.published_at && <span className="text-muted"> · প্রকাশ {bnDateLong(rel.published_at.slice(0, 10))}</span>}
            </p>
            <p>
              এই ডিভাইসে চলছে: <b>{bnDigits(APP_VERSION)}</b>
              {platform !== "web" && (newer ? <span className="ml-2 text-accent-600">— নতুন সংস্করণ আছে, অ্যাপ নিজেই আপডেট করবে</span> : <span className="ml-2 text-brand-700">— সর্বশেষ</span>)}
            </p>
          </div>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            <DownloadCard
              title="Windows"
              subtitle="Windows 10 / 11 (64-bit)"
              asset={pick(rel, (n) => n.endsWith(".exe"))}
              current={platform === "desktop"}
              steps={["ফাইলটি ডাউনলোড করে ডাবল ক্লিক করুন।", "“Windows protected your PC” দেখালে More info → Run anyway।", "ইনস্টল শেষে ডেস্কটপের আইকন থেকে চালু করুন।"]}
            />
            <DownloadCard
              title="Android"
              subtitle="Android ৮.০ বা নতুন মোবাইল/ট্যাবলেট"
              asset={pick(rel, (n) => n.endsWith(".apk"))}
              current={platform === "android"}
              steps={["APK ফাইলটি মোবাইলে ডাউনলোড করে খুলুন।", "“Install unknown apps” অনুমতি চাইলে Allow দিন।", "Install চাপুন, তারপর অ্যাপ খুলুন।"]}
            />
            <DownloadCard
              title="Linux"
              subtitle="Ubuntu / Debian ও অন্যান্য"
              asset={pick(rel, (n) => n.endsWith(".appimage"))}
              steps={["AppImage ডাউনলোড করুন।", "Properties → Allow executing as program।", "ডাবল ক্লিক করে চালু করুন (নিজে আপডেট হয়)।"]}
            />
          </div>
          <div className="mt-4 flex flex-wrap gap-2 text-sm">
            {[pick(rel, (n) => n.endsWith(".deb")), pick(rel, (n) => n.endsWith(".dmg"))]
              .filter((a): a is ReleaseAsset => !!a)
              .map((a) => (
                <button key={a.name} className="chip" onClick={() => void openExternal(a.browser_download_url)}>
                  {a.name} ({size(a.size)})
                </button>
              ))}
            <button className="chip" onClick={() => void openExternal(rel.html_url)}>
              সব ফাইল ও পরিবর্তনের তালিকা
            </button>
          </div>
          {webUrl && platform !== "web" && (
            <Card title="ব্রাউজারে ব্যবহার" className="mt-4">
              <p className="text-sm text-muted">
                ইনস্টল ছাড়াই ব্রাউজারে খুলতে পারেন:{" "}
                <button className="font-medium text-brand-700 underline" onClick={() => void openExternal(`${webUrl}/app`)}>
                  {webUrl.replace(/^https?:\/\//, "")}/app
                </button>
              </p>
            </Card>
          )}
          {rel.body && (
            <Card title="এই সংস্করণে যা নতুন" className="mt-4">
              <pre className="whitespace-pre-wrap font-sans text-sm text-muted">{plainNotes(rel.body)}</pre>
            </Card>
          )}
        </>
      )}
    </div>
  );
}

/** GitHub release notes are Markdown; show them as plain text. */
function plainNotes(md: string): string {
  return md
    .replace(/\r\n/g, "\n")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/__(.+?)__/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, "$1 ($2)")
    .replace(/^\s*[-*]\s+/gm, "• ")
    .trim();
}
