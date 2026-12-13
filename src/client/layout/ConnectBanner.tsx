"use client";

import { useEffect, useState } from "react";
import { autoConnectSettled, connectDevice } from "../autoconnect";
import { useApp } from "../context";
import { Button, errorText, useUi } from "../ui";
import { useCloudLink } from "../views/CloudHint";
import { Bar } from "./UpdateBanner";

const LATER_KEY = "sm.connectLater";

/**
 * Asks for the password when this device is not connected to the school's server (it was logged in
 * before the server existed, the connection at login failed, or the server no longer accepts it).
 * Login connects by itself, but a device that stays logged in never passes through login again, and
 * only the password itself can prove who it is to the server. Hidden when the app has no server.
 */
export function ConnectBanner() {
  const { user, school } = useApp();
  const link = useCloudLink();
  const { toast } = useUi();
  const [settled, setSettled] = useState(false);
  const [later, setLater] = useState(() => typeof sessionStorage !== "undefined" && sessionStorage.getItem(LATER_KEY) === "1");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  // Wait for a connection started at login, so the bar does not flash while it finishes.
  useEffect(() => {
    let alive = true;
    void autoConnectSettled().then(() => alive && setSettled(true));
    return () => {
      alive = false;
    };
  }, []);

  if (!settled || later || !link || link.linked || !link.url) return null;

  async function connect(e: React.FormEvent) {
    e.preventDefault();
    if (!password) return;
    setBusy(true);
    try {
      await connectDevice(user.username, password, school?.name || "");
      setPassword("");
      toast("সার্ভারের সাথে যুক্ত হয়েছে — সিঙ্ক শুরু হচ্ছে");
    } catch (err) {
      toast(errorText(err), "error");
    } finally {
      setBusy(false);
    }
  }

  function remindLater() {
    sessionStorage.setItem(LATER_KEY, "1");
    setLater(true);
  }

  return (
    <Bar>
      <span className="min-w-0 flex-1 basis-80">
        {link.rejected ? (
          <>
            <strong>সার্ভার এই ডিভাইসকে আর গ্রহণ করছে না</strong> (পাসওয়ার্ড বদলানো হয়েছে বা সার্ভার নতুন করে চালু হয়েছে)। আবার যুক্ত করতে আপনার পাসওয়ার্ড দিন।
          </>
        ) : (
          <>
            <strong>এই ডিভাইস স্কুলের সার্ভারের সাথে যুক্ত নয়</strong> — তাই তথ্য ওয়েবসাইটে ও অন্য ডিভাইসে যাচ্ছে না। যুক্ত করতে আপনার পাসওয়ার্ড দিন।
          </>
        )}
      </span>
      <form onSubmit={(e) => void connect(e)} className="flex flex-wrap items-center gap-2">
        <input type="text" name="username" autoComplete="username" value={user.username} readOnly hidden />
        <input
          type="password"
          className="input h-8 w-44 py-1"
          autoComplete="current-password"
          aria-label={`${user.username}-এর পাসওয়ার্ড`}
          placeholder="পাসওয়ার্ড"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <Button type="submit" variant="primary" size="sm" busy={busy} disabled={!password}>
          যুক্ত করুন
        </Button>
        <button type="button" className="btn btn-sm btn-ghost" onClick={remindLater}>
          পরে
        </button>
      </form>
    </Bar>
  );
}
