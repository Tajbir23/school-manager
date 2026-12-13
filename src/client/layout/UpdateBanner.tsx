"use client";

import { useEffect, useState } from "react";
import { bnDigits } from "@/lib/bn";
import { AppNative, desktop, isAndroid, type DesktopUpdateStatus } from "../platform";
import { useUi } from "../ui";
import { checkAndroidUpdate, type AndroidUpdate } from "../updater";

const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;

export function UpdateBanner() {
  const [desk, setDesk] = useState<DesktopUpdateStatus | null>(null);
  const [android, setAndroid] = useState<AndroidUpdate | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const { toast } = useUi();

  useEffect(() => {
    const d = desktop();
    if (!d) return;
    void d.getUpdateStatus().then(setDesk).catch(() => undefined);
    return d.onUpdateStatus(setDesk);
  }, []);

  useEffect(() => {
    if (!isAndroid()) return;
    let alive = true;
    const run = () => void checkAndroidUpdate().then((u) => alive && setAndroid(u));
    run();
    const t = setInterval(run, CHECK_EVERY_MS);
    const sub = AppNative.addListener("downloadProgress", (e) => setProgress(Math.round(e.percent)));
    return () => {
      alive = false;
      clearInterval(t);
      void sub.then((h) => h.remove());
    };
  }, []);

  async function installAndroid() {
    if (!android) return;
    try {
      const { allowed } = await AppNative.canInstallPackages();
      if (!allowed) {
        toast("এই অ্যাপকে 'Install unknown apps' অনুমতি দিন, তারপর আবার আপডেট চাপুন", "info");
        await AppNative.openInstallSettings();
        return;
      }
      setProgress(0);
      await AppNative.downloadAndInstall({ url: android.url });
    } catch (err) {
      toast(`আপডেট ডাউনলোড ব্যর্থ: ${err instanceof Error ? err.message : String(err)}`, "error");
    } finally {
      setProgress(null);
    }
  }

  if (dismissed) return null;

  if (desk?.state === "downloaded") {
    return (
      <Bar>
        নতুন সংস্করণ {desk.version ? bnDigits(desk.version) : ""} প্রস্তুত। রিস্টার্ট করলেই আপডেট হয়ে যাবে।
        <button className="btn btn-sm btn-primary" onClick={() => void desktop()?.installUpdate()}>
          এখনই রিস্টার্ট করুন
        </button>
        <button className="btn btn-sm btn-ghost" onClick={() => setDismissed(true)}>
          পরে
        </button>
      </Bar>
    );
  }
  if (desk?.state === "downloading") {
    return <Bar>নতুন সংস্করণ ডাউনলোড হচ্ছে… {bnDigits(Math.round(desk.percent ?? 0))}%</Bar>;
  }
  if (android) {
    return (
      <Bar>
        নতুন সংস্করণ {bnDigits(android.version)} পাওয়া গেছে।
        {progress !== null ? (
          <span className="font-semibold">ডাউনলোড হচ্ছে… {bnDigits(progress)}%</span>
        ) : (
          <>
            <button className="btn btn-sm btn-primary" onClick={() => void installAndroid()}>
              আপডেট করুন
            </button>
            <button className="btn btn-sm btn-ghost" onClick={() => setDismissed(true)}>
              পরে
            </button>
          </>
        )}
      </Bar>
    );
  }
  return null;
}

/** The yellow notice bar under the top bar. */
export function Bar({ children }: { children: React.ReactNode }) {
  return <div className="no-print flex flex-wrap items-center gap-3 border-b border-gold-500/40 bg-[#fff8e1] px-4 py-2 text-sm text-[#5c4300]">{children}</div>;
}
