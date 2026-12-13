"use client";

import { useEffect, useState } from "react";
import { getApiUrl, getCloud } from "../cloud";
import { useApp } from "../context";
import { useSyncState } from "../hooks";
import { href } from "../router";

export interface CloudLink {
  /** This device sends its data to the server, and the server accepts it. */
  linked: boolean;
  /** It was connected, but the server no longer accepts it (password changed or server reset). */
  rejected: boolean;
  /** Cloud server (= the school's website) address. */
  url: string;
}

/** Whether this device sends its data to the cloud server, which is where the website reads from. */
export function useCloudLink(): CloudLink | null {
  const sync = useSyncState();
  const [link, setLink] = useState<CloudLink | null>(null);
  useEffect(() => {
    let alive = true;
    const rejected = sync.status === "auth";
    void Promise.all([getApiUrl(), getCloud()]).then(([url, cloud]) => {
      if (alive) setLink({ url, linked: !!cloud && !rejected, rejected: !!cloud && rejected });
    });
    return () => {
      alive = false;
    };
  }, [sync.status]);
  return link;
}

/**
 * Shown where something is published to the website (results, public notices, website text)
 * while cloud backup is off: until then it exists only on this device.
 */
export function WebsiteCloudHint({ link, what }: { link: CloudLink | null; what: string }) {
  const { can } = useApp();
  if (!link || link.linked) return null;
  return (
    <div role="status" className="no-print mb-4 rounded border border-gold-500/60 bg-[#fdf6e3] p-3 text-sm">
      <strong>{what} এখনো ওয়েবসাইটে যাবে না।</strong> ওয়েবসাইট তথ্য নেয় স্কুলের সার্ভার থেকে, কিন্তু এই ডিভাইস এখনো সার্ভারের সাথে যুক্ত নয়, তাই সব তথ্য শুধু এখানেই আছে।{" "}
      {can("settings") ? (
        <>
          <a href={href("/settings", { tab: "cloud" })}>সেটিংস → ক্লাউড ব্যাকআপ</a> থেকে ইউজারনেম-পাসওয়ার্ড দিয়ে যুক্ত করুন।
        </>
      ) : (
        "অ্যাডমিনকে সার্ভারের সাথে যুক্ত করতে বলুন।"
      )}
    </div>
  );
}
