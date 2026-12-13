"use client";

import { useEffect, useState } from "react";
import { bnDigits, parseNumber, todayISO } from "@/lib/bn";
import { APP_NAME, APP_VERSION, BUILD_TARGET, GITHUB_REPO, SOFTWARE_NAME } from "@/lib/constants";
import type { Role, School, User } from "@/lib/types";
import { createUser, ROLE_LABEL, setPassword } from "../auth";
import { eraseLocalData, exportBackup, importBackup, parseBackup } from "../backup";
import { cloudChangePassword, cloudDisconnect, cloudLogin, cloudRegister, getApiUrl, getCloud, setApiUrl, type CloudAccount } from "../cloud";
import { useApp } from "../context";
import { useSchool, useSyncState, useTable } from "../hooks";
import { compressImage } from "../image";
import { desktop, isAndroid, openExternal, platformName, saveTextFile, type DesktopUpdateStatus } from "../platform";
import { save } from "../repo";
import { setQuery, useRoute } from "../router";
import { getSyncEngine } from "../sync";
import { Button, Card, Checkbox, Field, Input, Loading, Modal, PageHeader, Select, Tabs, Textarea, errorText, useUi } from "../ui";
import { checkAndroidUpdate } from "../updater";

type Tab = "school" | "users" | "cloud" | "backup" | "about";

export default function Settings() {
  const { query } = useRoute();
  const tab = (query.get("tab") as Tab) || "school";
  return (
    <div>
      <PageHeader title="সেটিংস" />
      <Tabs
        value={tab}
        onChange={(v) => setQuery({ tab: v === "school" ? "" : v })}
        items={[
          { value: "school", label: "স্কুলের তথ্য" },
          { value: "users", label: "ইউজার" },
          { value: "cloud", label: "ক্লাউড ব্যাকআপ" },
          { value: "backup", label: "ব্যাকআপ ফাইল" },
          { value: "about", label: "আপডেট ও তথ্য" },
        ]}
      />
      {tab === "school" && <SchoolTab />}
      {tab === "users" && <UsersTab />}
      {tab === "cloud" && <CloudTab />}
      {tab === "backup" && <BackupTab />}
      {tab === "about" && <AboutTab />}
    </div>
  );
}

/* ------------------------------ School ------------------------------ */

function SchoolTab() {
  const school = useSchool();
  if (school === undefined) return <Loading />;
  return <SchoolForm initial={school ?? { academicYear: new Date().getFullYear(), headTitle: "প্রধান শিক্ষক" }} />;
}

function SchoolForm({ initial }: { initial: Partial<School> }) {
  const [f, setF] = useState<Partial<School>>(initial);
  const [busy, setBusy] = useState(false);
  const { toast } = useUi();
  const set = <K extends keyof School>(k: K, v: School[K]) => setF((p) => ({ ...p, [k]: v }));

  async function submit() {
    if (!f.name?.trim()) return toast("স্কুলের নাম দিন", "error");
    const year = parseNumber(String(f.academicYear ?? ""));
    if (!(year > 1990 && year < 2200)) return toast("সঠিক শিক্ষাবর্ষ দিন", "error");
    setBusy(true);
    try {
      const { id: _id, updatedAt: _u, deleted: _d, dirty: _dirty, ...rest } = f as School;
      void _id;
      void _u;
      void _d;
      void _dirty;
      await save("school", { ...rest, id: "school", name: f.name.trim(), academicYear: year });
      toast("সংরক্ষণ হয়েছে");
    } catch (err) {
      toast(errorText(err), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="স্কুলের তথ্য" actions={<Button variant="primary" busy={busy} onClick={() => void submit()}>সংরক্ষণ</Button>}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="স্কুলের নাম (বাংলায়)" required className="sm:col-span-2">
          <Input value={f.name ?? ""} onChange={(e) => set("name", e.target.value)} />
        </Field>
        <Field label="School name (English)">
          <Input value={f.nameEn ?? ""} onChange={(e) => set("nameEn", e.target.value)} />
        </Field>
        <Field label="EIIN">
          <Input value={f.eiin ?? ""} onChange={(e) => set("eiin", e.target.value)} />
        </Field>
        <Field label="স্থাপিত (সাল)">
          <Input value={f.established ?? ""} onChange={(e) => set("established", e.target.value)} />
        </Field>
        <Field label="চলতি শিক্ষাবর্ষ" hint="বকেয়া ও রিপোর্ট এই সাল ধরে হিসাব হবে">
          <Input value={String(f.academicYear ?? "")} onChange={(e) => set("academicYear", e.target.value as unknown as number)} inputMode="numeric" />
        </Field>
        <Field label="ঠিকানা" className="sm:col-span-2 lg:col-span-3">
          <Input value={f.address ?? ""} onChange={(e) => set("address", e.target.value)} />
        </Field>
        <Field label="ফোন">
          <Input value={f.phone ?? ""} onChange={(e) => set("phone", e.target.value)} />
        </Field>
        <Field label="ইমেইল">
          <Input value={f.email ?? ""} onChange={(e) => set("email", e.target.value)} type="email" />
        </Field>
        <Field label="ওয়েবসাইট">
          <Input value={f.website ?? ""} onChange={(e) => set("website", e.target.value)} />
        </Field>
        <Field label="প্রতিষ্ঠান প্রধানের নাম">
          <Input value={f.headName ?? ""} onChange={(e) => set("headName", e.target.value)} />
        </Field>
        <Field label="প্রতিষ্ঠান প্রধানের পদবি">
          <Input value={f.headTitle ?? ""} onChange={(e) => set("headTitle", e.target.value)} />
        </Field>
        <Field label="লোগো">
          <div className="flex items-center gap-3">
            {f.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={f.logo} alt="" className="h-12 w-12 rounded border border-line object-contain" />
            ) : (
              <span className="flex h-12 w-12 items-center justify-center rounded border border-dashed border-line text-xs text-muted">নেই</span>
            )}
            <label className="btn btn-secondary btn-sm cursor-pointer">
              নির্বাচন
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void compressImage(file, 256, 0.9, true).then((logo) => set("logo", logo), (err) => toast(errorText(err), "error"));
                }}
              />
            </label>
            {f.logo && (
              <Button size="sm" variant="ghost" onClick={() => set("logo", "")}>
                সরান
              </Button>
            )}
          </div>
        </Field>
        <Field label="রসিদের নিচে লেখা" className="sm:col-span-2 lg:col-span-3" hint="যেমন: প্রতি মাসের ১০ তারিখের মধ্যে বেতন পরিশোধ করুন">
          <Textarea rows={2} value={f.receiptNote ?? ""} onChange={(e) => set("receiptNote", e.target.value)} />
        </Field>
      </div>
    </Card>
  );
}

/* ------------------------------ Users ------------------------------ */

function UsersTab() {
  const { user: me } = useApp();
  const users = useTable("users");
  const { toast } = useUi();
  const [add, setAdd] = useState<{ username: string; name: string; role: Role; password: string } | null>(null);
  const [edit, setEdit] = useState<{ user: User; name: string; role: Role; active: boolean; password: string } | null>(null);
  const [busy, setBusy] = useState(false);

  if (!users) return <Loading />;
  const list = users.slice().sort((a, b) => a.username.localeCompare(b.username));
  const roleOptions = (Object.keys(ROLE_LABEL) as Role[]).map((r) => ({ value: r, label: ROLE_LABEL[r] }));

  async function submitAdd() {
    if (!add) return;
    if (!add.name.trim()) return toast("নাম দিন", "error");
    setBusy(true);
    try {
      await createUser(add);
      setAdd(null);
      toast("ইউজার তৈরি হয়েছে");
    } catch (err) {
      toast(errorText(err), "error");
    } finally {
      setBusy(false);
    }
  }

  async function submitEdit() {
    if (!edit) return;
    const activeAdmins = list.filter((u) => u.role === "admin" && u.active && u.id !== edit.user.id).length;
    if ((edit.role !== "admin" || !edit.active) && edit.user.role === "admin" && activeAdmins === 0) return toast("কমপক্ষে একজন সক্রিয় অ্যাডমিন থাকতে হবে", "error");
    if (!edit.name.trim()) return toast("নাম দিন", "error");
    setBusy(true);
    try {
      await save("users", { id: edit.user.id, name: edit.name.trim(), role: edit.role, active: edit.active });
      if (edit.password) await setPassword(edit.user.id, edit.password);
      setEdit(null);
      toast("সংরক্ষণ হয়েছে");
    } catch (err) {
      toast(errorText(err), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="ইউজার অ্যাকাউন্ট" bodyClassName="p-0 overflow-x-auto" actions={<Button variant="primary" size="sm" onClick={() => setAdd({ username: "", name: "", role: "teacher", password: "" })}>নতুন ইউজার</Button>}>
      <table className="tbl">
        <thead>
          <tr>
            <th>নাম</th>
            <th>ইউজারনেম</th>
            <th>ভূমিকা</th>
            <th>অবস্থা</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {list.map((u) => (
            <tr key={u.id}>
              <td className="font-medium">
                {u.name}
                {u.id === me.id && <span className="badge ml-2 bg-brand-100 text-brand-800">আপনি</span>}
              </td>
              <td>{u.username}</td>
              <td>{ROLE_LABEL[u.role]}</td>
              <td>{u.active ? "সক্রিয়" : <span className="text-accent-600">নিষ্ক্রিয়</span>}</td>
              <td className="text-right">
                <Button size="sm" variant="ghost" onClick={() => setEdit({ user: u, name: u.name, role: u.role, active: u.active, password: "" })}>
                  এডিট
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="border-t border-line p-3 text-xs text-muted">
        অ্যাডমিন: সব কিছু · হিসাবরক্ষক: বেতন-ফি, আয়-ব্যয়, শিক্ষার্থী দেখা · শিক্ষক: হাজিরা, পরীক্ষার নম্বর, শিক্ষার্থী দেখা। ইউজাররা ক্লাউড ব্যাকআপের মাধ্যমে সব ডিভাইসে লগইন করতে পারবেন।
      </div>
      <Modal
        open={!!add}
        title="নতুন ইউজার"
        onClose={() => setAdd(null)}
        footer={
          <>
            <Button onClick={() => setAdd(null)}>বাতিল</Button>
            <Button variant="primary" busy={busy} onClick={() => void submitAdd()}>
              তৈরি করুন
            </Button>
          </>
        }
      >
        {add && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="নাম" required>
              <Input value={add.name} onChange={(e) => setAdd({ ...add, name: e.target.value })} autoFocus />
            </Field>
            <Field label="ইউজারনেম (ইংরেজিতে)" required>
              <Input value={add.username} onChange={(e) => setAdd({ ...add, username: e.target.value })} autoCapitalize="none" />
            </Field>
            <Field label="ভূমিকা">
              <Select value={add.role} onChange={(e) => setAdd({ ...add, role: e.target.value as Role })} options={roleOptions} />
            </Field>
            <Field label="পাসওয়ার্ড" required hint="কমপক্ষে ৬ অক্ষর">
              <Input type="password" value={add.password} onChange={(e) => setAdd({ ...add, password: e.target.value })} autoComplete="new-password" />
            </Field>
          </div>
        )}
      </Modal>
      <Modal
        open={!!edit}
        title={`ইউজার এডিট — ${edit?.user.username ?? ""}`}
        onClose={() => setEdit(null)}
        footer={
          <>
            <Button onClick={() => setEdit(null)}>বাতিল</Button>
            <Button variant="primary" busy={busy} onClick={() => void submitEdit()}>
              সংরক্ষণ
            </Button>
          </>
        }
      >
        {edit && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="নাম">
              <Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
            </Field>
            <Field label="ভূমিকা">
              <Select value={edit.role} onChange={(e) => setEdit({ ...edit, role: e.target.value as Role })} options={roleOptions} />
            </Field>
            <Field label="নতুন পাসওয়ার্ড" hint="বদলাতে না চাইলে খালি রাখুন" className="sm:col-span-2">
              <Input type="password" value={edit.password} onChange={(e) => setEdit({ ...edit, password: e.target.value })} autoComplete="new-password" />
            </Field>
            <Checkbox label="সক্রিয় (লগইন করতে পারবে)" checked={edit.active} onChange={(v) => setEdit({ ...edit, active: v })} disabled={edit.user.id === me.id} />
          </div>
        )}
      </Modal>
    </Card>
  );
}

/* ------------------------------ Cloud ------------------------------ */

function CloudTab() {
  const sync = useSyncState();
  const { toast, confirm } = useUi();
  const { school } = useApp();
  const [cloud, setCloud] = useState<CloudAccount | null | undefined>(undefined);
  const [mode, setMode] = useState<"register" | "login">("register");
  const [email, setEmail] = useState("");
  const [password, setPasswordValue] = useState("");
  const [apiUrl, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [pw, setPw] = useState<{ cur: string; next: string } | null>(null);

  useEffect(() => {
    void getCloud().then(setCloud);
    void getApiUrl().then(setUrl);
  }, [sync.status]);

  async function connect(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (BUILD_TARGET === "app") await setApiUrl(apiUrl);
      const acc = mode === "register" ? await cloudRegister(email, password, school?.name || "School") : await cloudLogin(email, password);
      setCloud(acc);
      setPasswordValue("");
      toast("ক্লাউড ব্যাকআপ চালু হয়েছে — সিঙ্ক শুরু হচ্ছে");
      void getSyncEngine().syncNow().catch(() => undefined);
    } catch (err) {
      toast(errorText(err), "error");
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    if (!(await confirm({ title: "ক্লাউড ব্যাকআপ বন্ধ করবেন?", message: "এই ডিভাইসের ডাটা মুছবে না, শুধু ক্লাউডে ব্যাকআপ বন্ধ হবে। ক্লাউডে থাকা ডাটাও মুছবে না।", confirmLabel: "বন্ধ করুন", danger: true }))) return;
    await cloudDisconnect();
    setCloud(null);
    void getSyncEngine().syncNow().catch(() => undefined);
  }

  async function changeCloudPassword() {
    if (!pw) return;
    try {
      await cloudChangePassword(pw.cur, pw.next);
      setPw(null);
      toast("ক্লাউড পাসওয়ার্ড পরিবর্তন হয়েছে");
    } catch (err) {
      toast(errorText(err), "error");
    }
  }

  if (cloud === undefined) return <Loading />;

  const statusText: Record<string, string> = {
    disabled: "বন্ধ",
    idle: "চালু — সব ডাটা ব্যাকআপ আছে",
    syncing: "সিঙ্ক হচ্ছে…",
    offline: "ইন্টারনেট নেই — নেট এলে স্বয়ংক্রিয়ভাবে ব্যাকআপ হবে",
    error: "সমস্যা হয়েছে, কিছুক্ষণ পর আবার চেষ্টা হবে",
    auth: "লগইনের মেয়াদ শেষ — আবার সংযুক্ত করুন",
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="অবস্থা">
        <dl className="grid grid-cols-[140px_1fr] gap-y-2 text-sm">
          <dt className="text-muted">ক্লাউড ব্যাকআপ</dt>
          <dd className="font-medium">{cloud ? statusText[sync.status] ?? sync.status : "বন্ধ (শুধু এই ডিভাইসে সংরক্ষিত)"}</dd>
          {cloud && (
            <>
              <dt className="text-muted">অ্যাকাউন্ট</dt>
              <dd>{cloud.email}</dd>
              <dt className="text-muted">সার্ভার</dt>
              <dd className="break-all">{cloud.apiUrl}</dd>
            </>
          )}
          <dt className="text-muted">শেষ ব্যাকআপ</dt>
          <dd>{sync.lastSync ? new Date(sync.lastSync).toLocaleString("bn-BD") : "—"}</dd>
          <dt className="text-muted">অপেক্ষমাণ পরিবর্তন</dt>
          <dd>{bnDigits(sync.pending)}টি</dd>
          {sync.error && (
            <>
              <dt className="text-muted">ত্রুটি</dt>
              <dd className="text-accent-600">{sync.error}</dd>
            </>
          )}
        </dl>
        {cloud && (
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="primary" busy={sync.status === "syncing"} onClick={() => void getSyncEngine().syncNow().catch((err: unknown) => toast(errorText(err), "error"))}>
              এখনই সিঙ্ক করুন
            </Button>
            <Button onClick={() => setPw({ cur: "", next: "" })}>ক্লাউড পাসওয়ার্ড বদলান</Button>
            <Button variant="danger" onClick={() => void disconnect()}>
              বন্ধ করুন
            </Button>
          </div>
        )}
        <p className="mt-4 text-xs text-muted">
          সব কাজ আগে এই ডিভাইসের লোকাল ডাটাবেসে সংরক্ষিত হয়, তাই ইন্টারনেট ছাড়াও সফটওয়্যার চলে। ক্লাউড ব্যাকআপ চালু থাকলে ইন্টারনেট পাওয়া মাত্র পরিবর্তনগুলো স্বয়ংক্রিয়ভাবে ক্লাউডে চলে যায় এবং একই অ্যাকাউন্টে যুক্ত অন্য কম্পিউটার/মোবাইলে চলে আসে।
        </p>
      </Card>
      {(!cloud || sync.status === "auth") && (
        <Card title={cloud ? "আবার লগইন করুন" : "ক্লাউড ব্যাকআপ চালু করুন"}>
          {!cloud && (
            <Tabs
              value={mode}
              onChange={setMode}
              items={[
                { value: "register", label: "নতুন অ্যাকাউন্ট" },
                { value: "login", label: "আগের অ্যাকাউন্ট" },
              ]}
            />
          )}
          <form onSubmit={connect} className="grid gap-3">
            {BUILD_TARGET === "app" && (
              <Field label="সার্ভারের ঠিকানা" hint="আপনার ওয়েবসাইটের ঠিকানা">
                <Input value={apiUrl} onChange={(e) => setUrl(e.target.value)} placeholder="https://" autoCapitalize="none" inputMode="url" />
              </Field>
            )}
            <Field label="ইমেইল">
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoCapitalize="none" />
            </Field>
            <Field label="পাসওয়ার্ড" hint={mode === "register" && !cloud ? "কমপক্ষে ৮ অক্ষর — ভালো করে মনে রাখুন" : undefined}>
              <Input type="password" value={password} onChange={(e) => setPasswordValue(e.target.value)} required autoComplete={mode === "register" ? "new-password" : "current-password"} />
            </Field>
            <div>
              <Button type="submit" variant="primary" busy={busy}>
                {mode === "register" && !cloud ? "অ্যাকাউন্ট খুলুন ও চালু করুন" : "লগইন করুন"}
              </Button>
            </div>
          </form>
          {cloud && sync.status === "auth" && (
            <p className="mt-2 text-xs text-muted">একই ইমেইল ({cloud.email}) দিয়ে লগইন করুন।</p>
          )}
        </Card>
      )}
      <Modal
        open={!!pw}
        title="ক্লাউড পাসওয়ার্ড পরিবর্তন"
        onClose={() => setPw(null)}
        footer={
          <>
            <Button onClick={() => setPw(null)}>বাতিল</Button>
            <Button variant="primary" onClick={() => void changeCloudPassword()}>
              পরিবর্তন
            </Button>
          </>
        }
      >
        {pw && (
          <div className="grid gap-3">
            <Field label="বর্তমান পাসওয়ার্ড">
              <Input type="password" value={pw.cur} onChange={(e) => setPw({ ...pw, cur: e.target.value })} />
            </Field>
            <Field label="নতুন পাসওয়ার্ড" hint="কমপক্ষে ৮ অক্ষর">
              <Input type="password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />
            </Field>
          </div>
        )}
      </Modal>
    </div>
  );
}

/* ------------------------------ Backup ------------------------------ */

function BackupTab() {
  const { toast, confirm } = useUi();
  const [busy, setBusy] = useState(false);
  const [eraseText, setEraseText] = useState("");

  async function doExport() {
    setBusy(true);
    try {
      const data = await exportBackup();
      const ok = await saveTextFile(`school-backup-${todayISO()}.json`, JSON.stringify(data), "application/json");
      if (ok) toast("ব্যাকআপ ফাইল তৈরি হয়েছে");
    } catch (err) {
      toast(errorText(err), "error");
    } finally {
      setBusy(false);
    }
  }

  async function doImport(file: File | undefined) {
    if (!file) return;
    try {
      const backup = parseBackup(await file.text());
      if (!(await confirm({ title: "ব্যাকআপ থেকে ডাটা আনবেন?", message: `${new Date(backup.exportedAt).toLocaleString("bn-BD")} তারিখের ব্যাকআপ। বর্তমান ডাটার সাথে মিলিয়ে নতুনগুলো যোগ/হালনাগাদ হবে — কিছু মুছবে না।`, confirmLabel: "আনুন" }))) return;
      setBusy(true);
      const r = await importBackup(backup);
      toast(`সম্পন্ন: নতুন ${bnDigits(r.added)}, হালনাগাদ ${bnDigits(r.updated)}, অপরিবর্তিত ${bnDigits(r.skipped)}`);
    } catch (err) {
      toast(errorText(err), "error");
    } finally {
      setBusy(false);
    }
  }

  async function erase() {
    if (eraseText !== "DELETE") return toast("নিশ্চিত করতে DELETE লিখুন", "error");
    if (!(await confirm({ title: "সব লোকাল ডাটা মুছবেন?", message: "এই ডিভাইস থেকে সব তথ্য স্থায়ীভাবে মুছে যাবে। ক্লাউড বা ব্যাকআপ ফাইল না থাকলে আর ফেরত পাওয়া যাবে না।", danger: true, confirmLabel: "স্থায়ীভাবে মুছুন" }))) return;
    getSyncEngine().stop();
    await eraseLocalData();
    window.location.reload();
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="ব্যাকআপ ফাইল (পেনড্রাইভে রাখার জন্য)">
        <p className="mb-3 text-sm text-muted">সব ডাটা একটি ফাইলে সংরক্ষণ করুন। নিয়মিত (যেমন প্রতি সপ্তাহে) ব্যাকআপ ফাইল পেনড্রাইভ/গুগল ড্রাইভে রাখুন।</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" busy={busy} onClick={() => void doExport()}>
            ব্যাকআপ ফাইল তৈরি করুন
          </Button>
          <label className="btn btn-secondary cursor-pointer">
            ব্যাকআপ ফাইল থেকে আনুন
            <input type="file" accept=".json,application/json" className="hidden" onChange={(e) => void doImport(e.target.files?.[0])} />
          </label>
        </div>
      </Card>
      <Card title="বিপজ্জনক এলাকা">
        <p className="mb-3 text-sm text-muted">এই ডিভাইস থেকে সব ডাটা মুছে নতুন করে শুরু করতে চাইলে নিচে DELETE লিখে বাটন চাপুন।</p>
        <div className="flex flex-wrap gap-2">
          <Input className="!w-40" value={eraseText} onChange={(e) => setEraseText(e.target.value)} placeholder="DELETE" />
          <Button variant="danger" onClick={() => void erase()}>
            সব লোকাল ডাটা মুছুন
          </Button>
        </div>
      </Card>
    </div>
  );
}

/* ------------------------------ About / Update ------------------------------ */

function AboutTab() {
  const { toast } = useUi();
  const [desk, setDesk] = useState<DesktopUpdateStatus | null>(null);
  const [checking, setChecking] = useState(false);
  const platform = platformName();

  useEffect(() => {
    const d = desktop();
    if (!d) return;
    void d.getUpdateStatus().then(setDesk);
    return d.onUpdateStatus(setDesk);
  }, []);

  async function check() {
    setChecking(true);
    try {
      const d = desktop();
      if (d) {
        const s = await d.checkForUpdates();
        setDesk(s);
        if (s.state === "none") toast("আপনি সর্বশেষ সংস্করণ ব্যবহার করছেন");
        if (s.state === "error") toast(`আপডেট চেক করা যায়নি: ${s.error ?? ""}`, "error");
      } else if (isAndroid()) {
        const u = await checkAndroidUpdate();
        toast(u ? `নতুন সংস্করণ ${bnDigits(u.version)} পাওয়া গেছে — উপরের ব্যানার থেকে আপডেট করুন` : "আপনি সর্বশেষ সংস্করণ ব্যবহার করছেন", "info");
      }
    } catch (err) {
      toast(errorText(err), "error");
    } finally {
      setChecking(false);
    }
  }

  const platformLabel = { desktop: "ডেস্কটপ অ্যাপ", android: "অ্যান্ড্রয়েড অ্যাপ", web: "ওয়েব" }[platform];

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title={SOFTWARE_NAME}>
        <dl className="grid grid-cols-[140px_1fr] gap-y-2 text-sm">
          <dt className="text-muted">যে স্কুলের জন্য</dt>
          <dd className="font-medium">{APP_NAME}</dd>
          <dt className="text-muted">সংস্করণ</dt>
          <dd className="font-medium">{bnDigits(APP_VERSION)}</dd>
          <dt className="text-muted">প্ল্যাটফর্ম</dt>
          <dd>{platformLabel}</dd>
          {desk && (
            <>
              <dt className="text-muted">আপডেট</dt>
              <dd>
                {{ idle: "—", checking: "চেক হচ্ছে…", available: "নতুন সংস্করণ পাওয়া গেছে, ডাউনলোড হচ্ছে", downloading: `ডাউনলোড ${bnDigits(Math.round(desk.percent ?? 0))}%`, downloaded: "ডাউনলোড সম্পন্ন — রিস্টার্ট করুন", none: "সর্বশেষ সংস্করণ", error: `ত্রুটি: ${desk.error ?? ""}` }[desk.state]}
              </dd>
            </>
          )}
        </dl>
        <div className="mt-4 flex flex-wrap gap-2">
          {platform !== "web" && (
            <Button variant="primary" busy={checking} onClick={() => void check()}>
              আপডেট চেক করুন
            </Button>
          )}
          {desk?.state === "downloaded" && (
            <Button variant="primary" onClick={() => void desktop()?.installUpdate()}>
              রিস্টার্ট করে আপডেট
            </Button>
          )}
          {GITHUB_REPO && (
            <Button onClick={() => void openExternal(`https://github.com/${GITHUB_REPO}/releases/latest`)}>সব ডাউনলোড</Button>
          )}
        </div>
        <p className="mt-4 text-xs text-muted">
          {platform === "web"
            ? "ওয়েব সংস্করণ সবসময় সর্বশেষ থাকে।"
            : "নতুন সংস্করণ প্রকাশ হলে অ্যাপ নিজেই খুঁজে নেয় এবং আপডেট করার অনুরোধ দেখায় — আপনার ডাটা অক্ষত থাকে।"}
        </p>
      </Card>
      <Card title="সহায়তা">
        <ul className="list-disc space-y-1 pl-5 text-sm">
          <li>প্রথমে &quot;শ্রেণি ও বিষয়&quot; থেকে শ্রেণি, শাখা ও বিষয় ঠিক করুন।</li>
          <li>&quot;বেতন ও ফি → ফি নির্ধারণ&quot; থেকে প্রতিটি শ্রেণির মাসিক বেতন দিন।</li>
          <li>শিক্ষার্থী ভর্তি করুন, তারপর হাজিরা, বেতন আদায়, পরীক্ষার নম্বর দিন।</li>
          <li>&quot;ক্লাউড ব্যাকআপ&quot; চালু রাখুন — কম্পিউটার নষ্ট হলেও ডাটা হারাবে না।</li>
          <li>একাধিক কম্পিউটার/মোবাইলে একই ক্লাউড অ্যাকাউন্টে লগইন করলে সব জায়গায় একই ডাটা থাকবে।</li>
        </ul>
      </Card>
    </div>
  );
}
