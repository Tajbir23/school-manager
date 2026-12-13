import type { Metadata } from "next";
import Link from "next/link";
import { bnDateLong, bnDigits } from "@/lib/bn";
import { APP_NAME } from "@/lib/constants";
import { SiteFooter, SiteHeader } from "@/site/Chrome";
import { getLatestRelease, pickAsset, type Asset } from "@/site/release";

export const metadata: Metadata = { title: "ডাউনলোড", description: `${APP_NAME} — সফটওয়্যার ডাউনলোড (Windows, Android, Linux)` };
export const revalidate = 300;

function size(bytes: number) {
  return `${bnDigits((bytes / (1024 * 1024)).toFixed(1))} MB`;
}

function DownloadCard({ title, subtitle, asset, steps, badge }: { title: string; subtitle: string; asset?: Asset; steps: string[]; badge: string }) {
  return (
    <div className="card flex flex-col p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl">{title}</h2>
          <p className="text-sm text-muted">{subtitle}</p>
        </div>
        <span className="badge bg-brand-100 text-brand-800">{badge}</span>
      </div>
      <ol className="mt-4 flex-1 list-decimal space-y-1 pl-5 text-sm text-muted">
        {steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
      {asset ? (
        <a href={asset.url} className="btn btn-primary mt-5 !py-2.5 text-base no-underline" rel="nofollow">
          ডাউনলোড ({size(asset.size)})
        </a>
      ) : (
        <span className="btn btn-secondary mt-5 cursor-not-allowed !py-2.5 opacity-60">শীঘ্রই আসছে</span>
      )}
    </div>
  );
}

export default async function DownloadPage() {
  const release = await getLatestRelease();
  const exe = pickAsset(release, (n) => n.endsWith(".exe") && !n.endsWith(".blockmap"));
  const apk = pickAsset(release, (n) => n.endsWith(".apk"));
  const appImage = pickAsset(release, (n) => n.endsWith(".appimage"));
  const deb = pickAsset(release, (n) => n.endsWith(".deb"));
  const dmg = pickAsset(release, (n) => n.endsWith(".dmg"));

  return (
    <div className="min-h-screen bg-paper">
      <SiteHeader />
      <section className="border-b-4 border-accent-500 bg-brand-900 py-12 text-center text-white">
        <h1 className="text-3xl text-white md:text-4xl">ডাউনলোড করুন</h1>
        <p className="mt-2 text-brand-100">
          {release ? (
            <>
              সর্বশেষ সংস্করণ {bnDigits(release.version)} · প্রকাশ {bnDateLong(release.publishedAt.slice(0, 10))}
            </>
          ) : (
            "সর্বশেষ সংস্করণের তথ্য এই মুহূর্তে পাওয়া যাচ্ছে না"
          )}
        </p>
        <p className="mt-1 text-sm text-brand-200">একবার ইনস্টল করলে নতুন সংস্করণ এলে অ্যাপ নিজেই আপডেট হয়ে যাবে।</p>
      </section>
      <main className="mx-auto max-w-6xl px-4 py-12">
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          <DownloadCard
            title="Windows"
            subtitle="Windows 10 / 11 (64-bit) কম্পিউটারের জন্য"
            badge="ডেস্কটপ"
            asset={exe}
            steps={["ফাইলটি ডাউনলোড করে ডাবল ক্লিক করুন।", "“Windows protected your PC” দেখালে More info → Run anyway চাপুন।", "ইনস্টল শেষে ডেস্কটপের আইকন থেকে চালু করুন।"]}
          />
          <DownloadCard
            title="Android"
            subtitle="Android ৮.০ বা নতুন মোবাইল/ট্যাবলেট"
            badge="মোবাইল"
            asset={apk}
            steps={["APK ফাইলটি ডাউনলোড করে খুলুন।", "“Install unknown apps” অনুমতি চাইলে Allow দিন।", "Install চাপুন — হয়ে গেলে অ্যাপ খুলুন।"]}
          />
          <DownloadCard
            title="Linux"
            subtitle="Ubuntu / Debian ও অন্যান্য ডিস্ট্রো"
            badge="ডেস্কটপ"
            asset={appImage ?? deb}
            steps={["AppImage ডাউনলোড করুন।", "Properties → Allow executing as program চালু করুন।", "ডাবল ক্লিক করে চালু করুন।"]}
          />
        </div>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3 text-sm">
          {deb && (
            <a href={deb.url} className="chip no-underline" rel="nofollow">
              Linux .deb ({size(deb.size)})
            </a>
          )}
          {dmg && (
            <a href={dmg.url} className="chip no-underline" rel="nofollow">
              macOS .dmg ({size(dmg.size)})
            </a>
          )}
          {release && (
            <a href={release.htmlUrl} className="chip no-underline" rel="nofollow">
              সব ফাইল ও পরিবর্তনের তালিকা
            </a>
          )}
        </div>

        <div className="card mt-10 p-6 text-center">
          <h2 className="text-xl">ইনস্টল ছাড়াই ব্যবহার করতে চান?</h2>
          <p className="mt-1 text-sm text-muted">ব্রাউজারেই পুরো সফটওয়্যার চলে। ডাটা আপনার ব্রাউজারে সংরক্ষিত থাকে এবং ক্লাউড ব্যাকআপ চালু করলে অন্য ডিভাইসেও পাওয়া যায়।</p>
          <Link href="/app" className="btn btn-primary mt-4 no-underline">
            ওয়েব সংস্করণ খুলুন
          </Link>
        </div>

        {release?.notes && (
          <div className="card mt-6 p-6">
            <h2 className="text-lg">এই সংস্করণে যা নতুন</h2>
            <pre className="mt-2 whitespace-pre-wrap font-sans text-sm text-muted">{release.notes}</pre>
          </div>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
