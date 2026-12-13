"use client";

import { useState } from "react";
import { bnDate, bnDateLong, todayISO } from "@/lib/bn";
import type { Notice } from "@/lib/types";
import { useApp } from "../context";
import { useTable } from "../hooks";
import { Icon } from "../icons";
import { PrintButton, PrintHeader, SignatureLine } from "../print";
import { remove, save } from "../repo";
import { Button, Checkbox, Empty, Field, Input, Loading, Modal, PageHeader, Textarea, cn, useUi } from "../ui";
import { useCloudLink, WebsiteCloudHint } from "./CloudHint";

export default function Notices() {
  const { school, can } = useApp();
  const link = useCloudLink();
  const notices = useTable("notices");
  const [edit, setEdit] = useState<Partial<Notice> | null>(null);
  const [printing, setPrinting] = useState<string | null>(null);
  const { toast, confirm } = useUi();
  const canEdit = can("noticesEdit");

  if (!notices) return <Loading />;
  const list = notices.slice().sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.date.localeCompare(a.date) || b.updatedAt - a.updatedAt);

  async function submit() {
    if (!edit) return;
    if (!edit.title?.trim()) return toast("শিরোনাম দিন", "error");
    await save("notices", { id: edit.id, title: edit.title.trim(), body: (edit.body ?? "").trim(), date: edit.date || todayISO(), pinned: !!edit.pinned, public: !!edit.public });
    setEdit(null);
    toast("নোটিশ সংরক্ষণ হয়েছে");
  }

  async function del(n: Notice) {
    if (!(await confirm({ title: "নোটিশ মুছবেন?", message: n.title, danger: true, confirmLabel: "মুছুন" }))) return;
    await remove("notices", n.id);
  }

  return (
    <div>
      <PageHeader
        title="নোটিশ বোর্ড"
        actions={
          canEdit && (
            <Button variant="primary" onClick={() => setEdit({ date: todayISO(), pinned: false, public: true, title: "", body: "" })}>
              <Icon name="plus" className="h-4 w-4" />
              নতুন নোটিশ
            </Button>
          )
        }
      />
      {canEdit && list.some((n) => n.public) && <WebsiteCloudHint link={link} what="“ওয়েবসাইটে” চিহ্নিত নোটিশ" />}
      {list.length === 0 ? (
        <Empty title="কোনো নোটিশ নেই" />
      ) : (
        <div className="space-y-3">
          {list.map((n) => (
            <article key={n.id} className={cn("card p-4", printing && printing !== n.id && "no-print", n.pinned && "border-l-4 border-l-accent-500")}>
              {printing === n.id && <PrintHeader school={school} title="নোটিশ" />}
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-lg">
                    {n.pinned && <span className="badge no-print mr-2 bg-accent-500 text-white">জরুরি</span>}
                    {n.title}
                    {n.public && <span className="badge no-print ml-2 bg-brand-100 align-middle text-xs text-brand-800">ওয়েবসাইটে</span>}
                  </h2>
                  <p className="text-xs text-muted">তারিখ: {printing === n.id ? bnDateLong(n.date) : bnDate(n.date)}</p>
                </div>
                <div className="no-print flex gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setPrinting(n.id);
                    }}
                  >
                    প্রিন্ট
                  </Button>
                  {canEdit && (
                    <>
                      <Button size="sm" variant="ghost" onClick={() => setEdit(n)}>
                        এডিট
                      </Button>
                      <Button size="sm" variant="ghost" className="text-accent-600" onClick={() => void del(n)}>
                        মুছুন
                      </Button>
                    </>
                  )}
                </div>
              </div>
              {n.body && <p className="mt-2 whitespace-pre-wrap">{n.body}</p>}
              {printing === n.id && (
                <>
                  <div className="flex justify-end">
                    <SignatureLine label={school?.headTitle || "প্রধান শিক্ষক"} />
                  </div>
                  <div className="no-print mt-3 flex gap-2 border-t border-line pt-3">
                    <PrintButton label="এই নোটিশ প্রিন্ট করুন" />
                    <Button onClick={() => setPrinting(null)}>বন্ধ</Button>
                  </div>
                </>
              )}
            </article>
          ))}
        </div>
      )}
      <Modal
        open={!!edit}
        wide
        title={edit?.id ? "নোটিশ এডিট" : "নতুন নোটিশ"}
        onClose={() => setEdit(null)}
        footer={
          <>
            <Button onClick={() => setEdit(null)}>বাতিল</Button>
            <Button variant="primary" onClick={() => void submit()}>
              সংরক্ষণ
            </Button>
          </>
        }
      >
        {edit && (
          <div className="grid gap-3">
            <Field label="শিরোনাম" required>
              <Input value={edit.title ?? ""} onChange={(e) => setEdit({ ...edit, title: e.target.value })} autoFocus />
            </Field>
            <Field label="তারিখ">
              <Input type="date" value={edit.date ?? todayISO()} onChange={(e) => setEdit({ ...edit, date: e.target.value })} />
            </Field>
            <Field label="বিস্তারিত">
              <Textarea rows={8} value={edit.body ?? ""} onChange={(e) => setEdit({ ...edit, body: e.target.value })} />
            </Field>
            <Checkbox label="জরুরি / উপরে পিন করে রাখুন" checked={!!edit.pinned} onChange={(v) => setEdit({ ...edit, pinned: v })} />
            <Checkbox label="স্কুলের ওয়েবসাইটের নোটিশ বোর্ডে দেখান (সবাই দেখতে পাবে)" checked={!!edit.public} onChange={(v) => setEdit({ ...edit, public: v })} />
          </div>
        )}
      </Modal>
    </div>
  );
}
