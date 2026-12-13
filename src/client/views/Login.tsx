"use client";

import { useState } from "react";
import { APP_NAME, APP_VERSION, SOFTWARE_NAME } from "@/lib/constants";
import { SCHOOL_LOGO } from "@/lib/school";
import type { School, User } from "@/lib/types";
import { findUser, login, setPassword } from "../auth";
import { apiRequest, getCloud } from "../cloud";
import { Button, Field, Input, Modal, errorText, useUi } from "../ui";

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
      onLogin(await login(username, password));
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

/** Reset a local password by proving ownership of the cloud account. */
function ForgotPassword({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { toast } = useUi();
  const [email, setEmail] = useState("");
  const [cloudPass, setCloudPass] = useState("");
  const [username, setUsername] = useState("");
  const [newPass, setNewPass] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    setBusy(true);
    setError("");
    try {
      const cloud = await getCloud();
      if (!cloud) throw new Error("ক্লাউড ব্যাকআপ চালু না থাকায় এখানে পাসওয়ার্ড রিসেট করা যাবে না। অন্য অ্যাডমিনকে দিয়ে রিসেট করান।");
      if (email.trim().toLowerCase() !== cloud.email) throw new Error("এই ডিভাইসের সাথে যুক্ত ক্লাউড ইমেইল মেলেনি");
      await apiRequest(cloud.apiUrl, "/api/auth/login", { method: "POST", body: { email, password: cloudPass } });
      const user = await findUser(username);
      if (!user) throw new Error("এই ইউজারনেম পাওয়া যায়নি");
      await setPassword(user.id, newPass);
      toast("পাসওয়ার্ড পরিবর্তন হয়েছে, এখন লগইন করুন");
      onClose();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      title="পাসওয়ার্ড রিসেট"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>বাতিল</Button>
          <Button variant="primary" busy={busy} onClick={() => void submit()}>
            রিসেট করুন
          </Button>
        </>
      }
    >
      <p className="mb-3 text-sm text-muted">ক্লাউড ব্যাকআপ অ্যাকাউন্টের ইমেইল ও পাসওয়ার্ড দিয়ে যাচাই করে যেকোনো ইউজারের পাসওয়ার্ড নতুন করে দিতে পারবেন (ইন্টারনেট লাগবে)।</p>
      <div className="grid gap-3">
        <Field label="ক্লাউড ইমেইল">
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="ক্লাউড পাসওয়ার্ড">
          <Input type="password" value={cloudPass} onChange={(e) => setCloudPass(e.target.value)} />
        </Field>
        <Field label="যে ইউজারের পাসওয়ার্ড বদলাবেন">
          <Input value={username} onChange={(e) => setUsername(e.target.value)} autoCapitalize="none" />
        </Field>
        <Field label="নতুন পাসওয়ার্ড">
          <Input type="password" value={newPass} onChange={(e) => setNewPass(e.target.value)} />
        </Field>
        {error && <p className="text-sm text-accent-600">{error}</p>}
      </div>
    </Modal>
  );
}
