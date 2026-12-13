"use client";

import { useState } from "react";
import { ROLE_LABEL, setPassword, verifyPassword } from "../auth";
import { useApp } from "../context";
import { save } from "../repo";
import { Button, Card, Field, Input, PageHeader, errorText, useUi } from "../ui";

export default function Profile() {
  const { user } = useApp();
  const { toast } = useUi();
  const [name, setName] = useState(user.name);
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [confirmPass, setConfirmPass] = useState("");
  const [busy, setBusy] = useState(false);

  async function saveName() {
    if (!name.trim()) return toast("নাম দিন", "error");
    await save("users", { id: user.id, name: name.trim() });
    toast("নাম পরিবর্তন হয়েছে");
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    if (next !== confirmPass) return toast("নতুন পাসওয়ার্ড দুইবার একই হয়নি", "error");
    setBusy(true);
    try {
      if (!(await verifyPassword(user, cur))) throw new Error("বর্তমান পাসওয়ার্ড ভুল");
      await setPassword(user.id, next);
      setCur("");
      setNext("");
      setConfirmPass("");
      toast("পাসওয়ার্ড পরিবর্তন হয়েছে");
    } catch (err) {
      toast(errorText(err), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-2xl">
      <PageHeader title="আমার প্রোফাইল" subtitle={`ইউজারনেম: ${user.username} · ভূমিকা: ${ROLE_LABEL[user.role]}`} />
      <div className="space-y-4">
        <Card title="নাম">
          <div className="flex gap-2">
            <Input value={name} onChange={(e) => setName(e.target.value)} />
            <Button variant="primary" onClick={() => void saveName()}>
              সংরক্ষণ
            </Button>
          </div>
        </Card>
        <Card title="পাসওয়ার্ড পরিবর্তন">
          <form onSubmit={changePassword} className="grid gap-3">
            <Field label="বর্তমান পাসওয়ার্ড">
              <Input type="password" value={cur} onChange={(e) => setCur(e.target.value)} autoComplete="current-password" required />
            </Field>
            <Field label="নতুন পাসওয়ার্ড" hint="কমপক্ষে ৬ অক্ষর">
              <Input type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" required />
            </Field>
            <Field label="নতুন পাসওয়ার্ড আবার">
              <Input type="password" value={confirmPass} onChange={(e) => setConfirmPass(e.target.value)} autoComplete="new-password" required />
            </Field>
            <div>
              <Button type="submit" variant="primary" busy={busy}>
                পাসওয়ার্ড পরিবর্তন
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </div>
  );
}
