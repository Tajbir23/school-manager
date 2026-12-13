"use client";

import { useEffect, useState } from "react";
import { APP_NAME, APP_TAGLINE, BUILD_TARGET, DEFAULT_API_URL } from "@/lib/constants";
import { SCHOOL, SCHOOL_LOGO } from "@/lib/school";
import { autoConnect } from "../autoconnect";
import { cloudSchoolLogin, getApiUrl, setApiUrl } from "../cloud";
import { getDb } from "../db";
import { setupSchool } from "../seed";
import { getSyncEngine } from "../sync";
import { useSyncState } from "../hooks";
import { Button, Field, Input, Tabs, errorText } from "../ui";

export default function Setup({ onDone }: { onDone: (adminId: string) => void }) {
  const [tab, setTab] = useState<"new" | "restore">("new");
  return (
    <div className="min-h-screen bg-paper">
      <div className="border-b-4 border-accent-500 bg-brand-900 px-4 py-6 text-center text-white">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={SCHOOL_LOGO} alt="" className="mx-auto h-16 w-16 rounded-full bg-white object-contain p-1" />
        <h1 className="mt-2 text-2xl text-white">{APP_NAME}</h1>
        <p className="text-sm text-brand-100">{APP_TAGLINE}</p>
      </div>
      <div className="mx-auto max-w-2xl p-4">
        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            { value: "new", label: "নতুন স্কুল চালু করুন" },
            { value: "restore", label: "আগের ডাটা সার্ভার থেকে আনুন" },
          ]}
        />
        {tab === "new" ? <NewSchool onDone={onDone} /> : <Restore />}
      </div>
    </div>
  );
}

function NewSchool({ onDone }: { onDone: (id: string) => void }) {
  const [f, setF] = useState({ schoolName: SCHOOL.name, eiin: SCHOOL.eiin, address: SCHOOL.address, phone: SCHOOL.phone, adminName: "", username: "admin", password: "", confirm: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (f.password !== f.confirm) return setError("দুইটি পাসওয়ার্ড মেলেনি");
    setBusy(true);
    try {
      const id = await setupSchool(f);
      // Connect to the school's server (when reachable) so the data and website stay in step.
      void autoConnect(f.username, f.password, f.schoolName);
      onDone(id);
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="card p-5">
      <h2 className="mb-1 text-lg">স্কুলের তথ্য</h2>
      <p className="mb-4 text-sm text-muted">এই তথ্য রসিদ, মার্কশিট ও রিপোর্টে ছাপা হবে। পরে সেটিংস থেকে বদলানো যাবে।</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="স্কুলের নাম" required className="sm:col-span-2">
          <Input value={f.schoolName} onChange={set("schoolName")} required placeholder="যেমন: আদর্শ উচ্চ বিদ্যালয়" />
        </Field>
        <Field label="EIIN নম্বর">
          <Input value={f.eiin} onChange={set("eiin")} inputMode="numeric" />
        </Field>
        <Field label="ফোন">
          <Input value={f.phone} onChange={set("phone")} inputMode="tel" />
        </Field>
        <Field label="ঠিকানা" className="sm:col-span-2">
          <Input value={f.address} onChange={set("address")} placeholder="গ্রাম/রোড, উপজেলা, জেলা" />
        </Field>
      </div>
      <h2 className="mb-1 mt-6 text-lg">অ্যাডমিন অ্যাকাউন্ট</h2>
      <p className="mb-4 text-sm text-muted">এই ইউজারনেম ও পাসওয়ার্ড দিয়ে অ্যাপে লগইন করবেন (ইন্টারনেট ছাড়াও কাজ করবে)।</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="আপনার নাম" required>
          <Input value={f.adminName} onChange={set("adminName")} required />
        </Field>
        <Field label="ইউজারনেম (ইংরেজিতে)" required hint="ছোট হাতের অক্ষর, সংখ্যা">
          <Input value={f.username} onChange={set("username")} required autoCapitalize="none" />
        </Field>
        <Field label="পাসওয়ার্ড" required hint="কমপক্ষে ৬ অক্ষর">
          <Input type="password" value={f.password} onChange={set("password")} required autoComplete="new-password" />
        </Field>
        <Field label="পাসওয়ার্ড আবার লিখুন" required>
          <Input type="password" value={f.confirm} onChange={set("confirm")} required autoComplete="new-password" />
        </Field>
      </div>
      {error && <p className="mt-4 rounded border border-accent-500/40 bg-accent-500/5 px-3 py-2 text-sm text-accent-600">{error}</p>}
      <div className="mt-5 flex justify-end">
        <Button type="submit" variant="primary" busy={busy}>
          সেটআপ সম্পন্ন করুন
        </Button>
      </div>
    </form>
  );
}

function Restore() {
  const sync = useSyncState();
  const [apiUrl, setUrl] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  useEffect(() => {
    void getApiUrl().then(setUrl);
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setInfo("");
    try {
      if (BUILD_TARGET === "app" && !DEFAULT_API_URL) await setApiUrl(apiUrl);
      await cloudSchoolLogin(username, password);
      await getSyncEngine().syncNow();
      const users = await getDb().users.filter((u) => !u.deleted).count();
      if (users === 0) setInfo("সার্ভারে এখনো কোনো ডাটা পাওয়া যায়নি। 'নতুন স্কুল চালু করুন' থেকে সেটআপ করুন — ডাটা এই সার্ভারে ব্যাকআপ হবে।");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="card p-5">
      <h2 className="mb-1 text-lg">সার্ভার থেকে ডাটা আনুন</h2>
      <p className="mb-4 text-sm text-muted">স্কুলের সফটওয়্যার অন্য কম্পিউটার/মোবাইলে আগে থেকে চললে স্কুলের যেকোনো ইউজারের ইউজারনেম ও পাসওয়ার্ড দিন — সব ডাটা এই ডিভাইসে চলে আসবে, তারপর একই ইউজারনেম-পাসওয়ার্ডে লগইন করবেন। এর জন্য ইন্টারনেট লাগবে।</p>
      <div className="grid gap-3">
        {BUILD_TARGET === "app" && !DEFAULT_API_URL && (
          <Field label="সার্ভারের ঠিকানা" hint="আপনার ওয়েবসাইটের ঠিকানা, যেমন https://school.example.com">
            <Input value={apiUrl} onChange={(e) => setUrl(e.target.value)} placeholder="https://" inputMode="url" autoCapitalize="none" />
          </Field>
        )}
        <Field label="ইউজারনেম" required>
          <Input value={username} onChange={(e) => setUsername(e.target.value)} required autoCapitalize="none" autoComplete="username" />
        </Field>
        <Field label="পাসওয়ার্ড" required>
          <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </Field>
      </div>
      {busy && sync.progress && <p className="mt-3 text-sm text-brand-800">{sync.progress}</p>}
      {error && <p className="mt-4 rounded border border-accent-500/40 bg-accent-500/5 px-3 py-2 text-sm text-accent-600">{error}</p>}
      {info && <p className="mt-4 rounded border border-gold-500/40 bg-[#fff8e1] px-3 py-2 text-sm">{info}</p>}
      <div className="mt-5 flex justify-end">
        <Button type="submit" variant="primary" busy={busy}>
          লগইন করে ডাটা আনুন
        </Button>
      </div>
    </form>
  );
}
