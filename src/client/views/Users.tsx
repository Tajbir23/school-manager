"use client";

import { useState } from "react";
import { bnDigits } from "@/lib/bn";
import { ADMIN_ROLE_ID, ALL_PERMISSIONS, PERMISSION_GROUPS, PERMISSIONS, type Permission, type RoleDef } from "@/lib/permissions";
import type { User } from "@/lib/types";
import { createUser, setPassword } from "../auth";
import { useApp } from "../context";
import { useTable } from "../hooks";
import { newId } from "../ids";
import { remove, save } from "../repo";
import { setQuery, useRoute } from "../router";
import { Button, Card, Checkbox, Field, Input, Loading, Modal, PageHeader, Select, Tabs, errorText, useUi } from "../ui";

export default function Users() {
  const { isAdmin } = useApp();
  const { query } = useRoute();
  const tab = isAdmin && query.get("tab") === "roles" ? "roles" : "users";
  return (
    <div>
      <PageHeader title="ইউজার ও ভূমিকা" subtitle="কে সফটওয়্যারের কোন অংশ ব্যবহার করতে পারবেন" />
      {isAdmin && (
        <Tabs
          value={tab}
          onChange={(v) => setQuery({ tab: v === "users" ? "" : v })}
          items={[
            { value: "users", label: "ইউজার" },
            { value: "roles", label: "ভূমিকা ও অনুমতি" },
          ]}
        />
      )}
      {tab === "users" ? <UsersTab /> : <RolesTab />}
    </div>
  );
}

/* ------------------------------ Users ------------------------------ */

interface AddForm {
  username: string;
  name: string;
  role: string;
  password: string;
}

interface EditForm {
  user: User;
  name: string;
  role: string;
  active: boolean;
  password: string;
}

function UsersTab() {
  const { user: me, roles, isAdmin } = useApp();
  const users = useTable("users");
  const { toast } = useUi();
  const [add, setAdd] = useState<AddForm | null>(null);
  const [edit, setEdit] = useState<EditForm | null>(null);
  const [busy, setBusy] = useState(false);

  if (!users) return <Loading />;
  const list = users.slice().sort((a, b) => Number(b.role === ADMIN_ROLE_ID) - Number(a.role === ADMIN_ROLE_ID) || a.username.localeCompare(b.username));
  // Only an admin may create admins or change an admin's account.
  const assignable = roles.filter((r) => isAdmin || r.id !== ADMIN_ROLE_ID);
  const roleOptions = assignable.map((r) => ({ value: r.id, label: r.name }));
  const roleLabel = (id: string) => roles.find((r) => r.id === id)?.name ?? "অজানা ভূমিকা (মুছে ফেলা হয়েছে)";
  const canTouch = (u: User) => isAdmin || u.role !== ADMIN_ROLE_ID;
  const defaultRole = assignable.find((r) => r.id === "teacher")?.id ?? assignable.find((r) => r.id !== ADMIN_ROLE_ID)?.id ?? "";

  async function submitAdd() {
    if (!add) return;
    if (!add.name.trim()) return toast("নাম দিন", "error");
    if (!assignable.some((r) => r.id === add.role)) return toast("ভূমিকা নির্বাচন করুন", "error");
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
    if (!edit.name.trim()) return toast("নাম দিন", "error");
    if (!canTouch(edit.user) || (edit.role === ADMIN_ROLE_ID && !isAdmin)) return toast("শুধু অ্যাডমিন এটি করতে পারেন", "error");
    const activeAdmins = list.filter((u) => u.role === ADMIN_ROLE_ID && u.active && u.id !== edit.user.id).length;
    if ((edit.role !== ADMIN_ROLE_ID || !edit.active) && edit.user.role === ADMIN_ROLE_ID && activeAdmins === 0) return toast("কমপক্ষে একজন সক্রিয় অ্যাডমিন থাকতে হবে", "error");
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

  const self = edit?.user.id === me.id;

  return (
    <Card
      title="ইউজার অ্যাকাউন্ট"
      bodyClassName="p-0 overflow-x-auto"
      actions={
        <Button variant="primary" size="sm" onClick={() => setAdd({ username: "", name: "", role: defaultRole, password: "" })}>
          নতুন ইউজার
        </Button>
      }
    >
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
              <td>{roleLabel(u.role)}</td>
              <td>{u.active ? "সক্রিয়" : <span className="text-accent-600">নিষ্ক্রিয়</span>}</td>
              <td className="text-right">
                {canTouch(u) && (
                  <Button size="sm" variant="ghost" onClick={() => setEdit({ user: u, name: u.name, role: u.role, active: u.active, password: "" })}>
                    এডিট
                  </Button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="border-t border-line p-3 text-xs text-muted">
        প্রত্যেক ইউজার শুধু নিজের ভূমিকার অনুমতি পাওয়া অংশগুলো দেখতে পান। {isAdmin ? "ভূমিকা ও অনুমতি বদলাতে উপরের “ভূমিকা ও অনুমতি” ট্যাব দেখুন।" : "অ্যাডমিন অ্যাকাউন্ট শুধু অ্যাডমিন বদলাতে পারেন।"} ক্লাউড ব্যাকআপ চালু থাকলে ইউজাররা সব ডিভাইসে লগইন করতে পারবেন।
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
            <Field label="ভূমিকা" required>
              <Select value={add.role} onChange={(e) => setAdd({ ...add, role: e.target.value })} options={roleOptions} />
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
            <Field label="ভূমিকা" hint={self ? "নিজের ভূমিকা নিজে বদলানো যায় না" : undefined}>
              <Select
                value={edit.role}
                onChange={(e) => setEdit({ ...edit, role: e.target.value })}
                options={roleOptions.some((o) => o.value === edit.role) ? roleOptions : [{ value: edit.role, label: roleLabel(edit.role) }, ...roleOptions]}
                disabled={self}
              />
            </Field>
            <Field label="নতুন পাসওয়ার্ড" hint="বদলাতে না চাইলে খালি রাখুন" className="sm:col-span-2">
              <Input type="password" value={edit.password} onChange={(e) => setEdit({ ...edit, password: e.target.value })} autoComplete="new-password" />
            </Field>
            <Checkbox label="সক্রিয় (লগইন করতে পারবে)" checked={edit.active} onChange={(v) => setEdit({ ...edit, active: v })} disabled={self} />
          </div>
        )}
      </Modal>
    </Card>
  );
}

/* ------------------------------ Roles ------------------------------ */

interface RoleForm {
  id?: string;
  kind: RoleDef["kind"];
  name: string;
  permissions: Permission[];
  /** A stored record exists (a default role that was changed). */
  stored: boolean;
}

function RolesTab() {
  const { roles } = useApp();
  const users = useTable("users");
  const records = useTable("roles");
  const { toast, confirm } = useUi();
  const [edit, setEdit] = useState<RoleForm | null>(null);
  const [busy, setBusy] = useState(false);

  if (!users || !records) return <Loading />;
  const userCount = (roleId: string) => users.filter((u) => u.role === roleId).length;
  const isStored = (id: string) => records.some((r) => r.id === id);

  async function submit() {
    if (!edit) return;
    const name = edit.name.trim();
    if (!name) return toast("ভূমিকার নাম দিন", "error");
    if (roles.some((r) => r.id !== edit.id && r.name.trim().toLowerCase() === name.toLowerCase())) return toast("এই নামে আগে থেকেই একটি ভূমিকা আছে", "error");
    setBusy(true);
    try {
      // Keep the canonical order so records compare cleanly across devices.
      await save("roles", { id: edit.id || `role-${newId()}`, name, permissions: ALL_PERMISSIONS.filter((p) => edit.permissions.includes(p)) });
      setEdit(null);
      toast("ভূমিকা সংরক্ষণ হয়েছে");
    } catch (err) {
      toast(errorText(err), "error");
    } finally {
      setBusy(false);
    }
  }

  async function del(r: RoleDef) {
    const n = userCount(r.id);
    if (n > 0) return toast(`${bnDigits(n)} জন ইউজারের এই ভূমিকা আছে — আগে তাদের অন্য ভূমিকা দিন`, "error");
    if (!(await confirm({ title: "ভূমিকা মুছবেন?", message: r.name, danger: true, confirmLabel: "মুছুন" }))) return;
    await remove("roles", r.id);
    toast("মুছে ফেলা হয়েছে");
  }

  async function reset(f: RoleForm) {
    if (!f.id || !(await confirm({ title: "শুরুর অনুমতিতে ফেরাবেন?", message: `${f.name} ভূমিকার নাম ও অনুমতি সফটওয়্যারের শুরুর অবস্থায় ফিরে যাবে।`, confirmLabel: "ফেরান" }))) return;
    await remove("roles", f.id);
    setEdit(null);
    toast("শুরুর অবস্থায় ফেরানো হয়েছে");
  }

  const toggle = (p: Permission, on: boolean) => edit && setEdit({ ...edit, permissions: on ? [...edit.permissions, p] : edit.permissions.filter((x) => x !== p) });

  return (
    <Card
      title="ভূমিকা ও অনুমতি"
      bodyClassName="p-0 overflow-x-auto"
      actions={
        <Button variant="primary" size="sm" onClick={() => setEdit({ kind: "custom", name: "", permissions: ["students", "notices"], stored: false })}>
          নতুন ভূমিকা
        </Button>
      }
    >
      <table className="tbl">
        <thead>
          <tr>
            <th>ভূমিকা</th>
            <th>অনুমতি</th>
            <th className="text-right">ইউজার</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {roles.map((r) => (
            <tr key={r.id}>
              <td className="font-medium">
                {r.name}
                {r.kind !== "custom" && <span className="badge ml-2 bg-[#eee] text-muted">{r.kind === "admin" ? "মূল" : "ডিফল্ট"}</span>}
              </td>
              <td className="text-sm text-muted">
                {r.kind === "admin" ? (
                  "সব অনুমতি (পরিবর্তনযোগ্য নয়)"
                ) : r.permissions.length === 0 ? (
                  <span className="text-accent-600">কোনো অনুমতি নেই</span>
                ) : (
                  PERMISSIONS.filter((p) => r.permissions.includes(p.key))
                    .map((p) => p.label)
                    .join(" · ")
                )}
              </td>
              <td className="text-right">{bnDigits(userCount(r.id))}</td>
              <td className="whitespace-nowrap text-right">
                {r.kind !== "admin" && (
                  <Button size="sm" variant="ghost" onClick={() => setEdit({ id: r.id, kind: r.kind, name: r.name, permissions: r.permissions, stored: isStored(r.id) })}>
                    এডিট
                  </Button>
                )}
                {r.kind === "custom" && (
                  <Button size="sm" variant="ghost" className="text-accent-600" onClick={() => void del(r)}>
                    মুছুন
                  </Button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="border-t border-line p-3 text-xs text-muted">
        ড্যাশবোর্ড ও নিজের প্রোফাইল সবাই দেখতে পান। অ্যাডমিন ভূমিকার সব অনুমতি থাকে; অ্যাডমিন ছাড়া কেউ ভূমিকা বদলাতে বা অ্যাডমিন অ্যাকাউন্ট বানাতে পারেন না।
      </div>
      <Modal
        open={!!edit}
        wide
        title={edit?.id ? `ভূমিকা এডিট — ${edit.name}` : "নতুন ভূমিকা"}
        onClose={() => setEdit(null)}
        footer={
          <>
            {edit?.kind === "default" && edit.stored && (
              <Button className="mr-auto" onClick={() => void reset(edit)}>
                শুরুর অবস্থায় ফেরান
              </Button>
            )}
            <Button onClick={() => setEdit(null)}>বাতিল</Button>
            <Button variant="primary" busy={busy} onClick={() => void submit()}>
              সংরক্ষণ
            </Button>
          </>
        }
      >
        {edit && (
          <div className="grid gap-4">
            <Field label="ভূমিকার নাম" required hint="যেমন: সহকারী প্রধান শিক্ষক, অফিস সহকারী, শ্রেণি শিক্ষক">
              <Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} autoFocus={!edit.id} />
            </Field>
            <div>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <p className="label !mb-0 mr-auto">অনুমতি ({bnDigits(edit.permissions.length)}টি)</p>
                <Button size="sm" variant="ghost" onClick={() => setEdit({ ...edit, permissions: [...ALL_PERMISSIONS] })}>
                  সব নির্বাচন
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setEdit({ ...edit, permissions: [] })}>
                  সব বাদ
                </Button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {PERMISSION_GROUPS.map((g) => (
                  <fieldset key={g} className="rounded border border-line p-3">
                    <legend className="px-1 text-sm font-semibold text-brand-900">{g}</legend>
                    <div className="grid gap-1.5">
                      {PERMISSIONS.filter((p) => p.group === g).map((p) => (
                        <Checkbox key={p.key} label={p.label} checked={edit.permissions.includes(p.key)} onChange={(v) => toggle(p.key, v)} />
                      ))}
                    </div>
                  </fieldset>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </Card>
  );
}
