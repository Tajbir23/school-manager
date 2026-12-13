"use client";

import { bnDigits } from "@/lib/bn";
import { useOnline, useSyncState } from "../hooks";
import { Icon } from "../icons";
import { href } from "../router";
import { cn, Spinner } from "../ui";

function timeAgo(ts: number | null): string {
  if (!ts) return "";
  const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (s < 60) return "এইমাত্র";
  const m = Math.round(s / 60);
  if (m < 60) return `${bnDigits(m)} মিনিট আগে`;
  const h = Math.round(m / 60);
  if (h < 24) return `${bnDigits(h)} ঘণ্টা আগে`;
  return `${bnDigits(Math.round(h / 24))} দিন আগে`;
}

export function SyncBadge() {
  const s = useSyncState();
  const online = useOnline();
  let text: string;
  let tone: string;
  let icon = "cloud";
  if (s.status === "disabled") {
    text = "শুধু লোকাল";
    tone = "border-line text-muted";
    icon = "cloudOff";
  } else if (s.status === "syncing") {
    text = s.progress ?? "সিঙ্ক হচ্ছে…";
    tone = "border-brand-300 text-brand-800";
  } else if (!online || s.status === "offline") {
    text = s.pending > 0 ? `অফলাইন · ${bnDigits(s.pending)} অপেক্ষমাণ` : "অফলাইন";
    tone = "border-gold-500/50 text-[#7a5a00]";
    icon = "cloudOff";
  } else if (s.status === "auth") {
    text = "ক্লাউডে আবার লগইন করুন";
    tone = "border-accent-500 text-accent-600";
    icon = "cloudOff";
  } else if (s.status === "error") {
    text = "সিঙ্কে সমস্যা";
    tone = "border-accent-500 text-accent-600";
  } else {
    text = s.pending > 0 ? `${bnDigits(s.pending)} অপেক্ষমাণ` : `ব্যাকআপ ${timeAgo(s.lastSync)}`;
    tone = "border-brand-300 text-brand-800";
  }
  return (
    <a href={href("/settings", { tab: "cloud" })} title={s.error ?? text} className={cn("chip no-underline", tone)}>
      {s.status === "syncing" ? <Spinner className="h-3.5 w-3.5" /> : <Icon name={icon} className="h-4 w-4" />}
      <span className="hidden max-w-48 truncate sm:inline">{text}</span>
    </a>
  );
}
