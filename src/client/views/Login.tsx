"use client";

import { useState } from "react";
import { APP_NAME, APP_VERSION, SOFTWARE_NAME } from "@/lib/constants";
import { SCHOOL_LOGO } from "@/lib/school";
import type { School, User } from "@/lib/types";
import { login } from "../auth";
import { autoConnect } from "../autoconnect";
import { Button, Field, Input, Modal, errorText } from "../ui";

export default function Login({ school, onLogin }: { school: School | null; onLogin: (u: User) => void }) {
  const [username, setUsername] = useState("");
  const [password, setPass] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [forgot, setForgot] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const user = await login(username, password);
      // Same login connects this device to the school's server (quietly skipped when offline).
      void autoConnect(username, password, school?.name ?? "");
      onLogin(user);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-brand-900 p-4" style={{ backgroundImage: "radial-gradient(circle at 20% 10%, #0f6b47 0, transparent 50%)" }}>
      <div className="card w-full max-w-sm overflow-hidden shadow-2xl">
        <div className="border-b-4 border-accent-500 bg-brand-50 px-6 py-5 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={school?.logo || SCHOOL_LOGO} alt="" className="mx-auto h-16 w-16 object-contain" />
          <h1 className="mt-2 text-lg">{school?.name || APP_NAME}</h1>
          <p className="text-sm text-muted">লগইন করুন</p>
        </div>
        <form onSubmit={submit} className="space-y-3 p-6">
          <Field label="ইউজারনেম">
            <Input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoCapitalize="none" autoFocus required />
          </Field>
          <Field label="পাসওয়ার্ড">
            <Input type="password" value={password} onChange={(e) => setPass(e.target.value)} autoComplete="current-password" required />
          </Field>
          {error && <p className="rounded border border-accent-500/40 bg-accent-500/5 px-3 py-2 text-sm text-accent-600">{error}</p>}
          <Button type="submit" variant="primary" className="w-full" busy={busy}>
            লগইন
          </Button>
          <button type="button" className="w-full text-center text-sm text-brand-700 hover:underline" onClick={() => setForgot(true)}>
            পাসওয়ার্ড ভুলে গেছেন?
          </button>
        </form>
      </div>
      <p className="mt-4 text-xs text-brand-200">
        {SOFTWARE_NAME} · সংস্করণ {APP_VERSION}
      </p>
      <ForgotPassword open={forgot} onClose={() => setForgot(false)} />
    </div>
  );
}

/** How to get back in after forgetting a password. */
function ForgotPassword({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} title="পাসওয়ার্ড ভুলে গেছেন?" onClose={onClose} footer={<Button onClick={onClose}>ঠিক আছে</Button>}>
      <div className="space-y-3 text-sm">
        <p>
          <strong>অন্য একজন অ্যাডমিন</strong> নিজের অ্যাকাউন্টে লগইন করে <strong>ইউজার ও ভূমিকা</strong> পাতা থেকে আপনাকে নতুন পাসওয়ার্ড দিতে পারবেন।
        </p>
        <p>
          <strong>একমাত্র অ্যাডমিন হলে:</strong> যে কম্পিউটার/VPS-এ স্কুলের সার্ভার চলে, সেখানে প্রজেক্ট ফোল্ডারে এই কমান্ড চালান:
        </p>
        <pre className="rounded bg-brand-50 px-3 py-2 font-mono text-xs">npm run reset-password -- admin</pre>
        <p className="text-muted">
          (admin-এর জায়গায় আপনার ইউজারনেম।) নতুন পাসওয়ার্ড কিছুক্ষণের মধ্যে সার্ভারে যুক্ত সব ডিভাইসে চলে আসবে, তারপর সেটা দিয়ে লগইন করুন। এর জন্য ডিভাইসটি সার্ভারের সাথে যুক্ত থাকতে হবে।
        </p>
      </div>
    </Modal>
  );
}
