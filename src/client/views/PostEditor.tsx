"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useState } from "react";
import { bnDigits, isISODate, todayISO } from "@/lib/bn";
import { POST_KINDS, POST_LIMITS } from "@/lib/posts";
import type { Post, PostKind } from "@/lib/types";
import { useApp } from "../context";
import { getDb } from "../db";
import { useRecord } from "../hooks";
import { newId } from "../ids";
import { preparePhoto } from "../image";
import { removeMany, save, saveMany } from "../repo";
import { navigate, useRoute } from "../router";
import { Button, Card, Checkbox, Empty, Field, Input, Loading, PageHeader, Select, Textarea, cn, errorText, useUi } from "../ui";
import { useCloudLink, WebsiteCloudHint } from "./CloudHint";

interface Fields {
  kind: PostKind;
  title: string;
  summary: string;
  body: string;
  date: string;
  eventDate: string;
  eventTime: string;
  place: string;
  author: string;
  published: boolean;
}

interface Img {
  id: string;
  caption: string;
  thumb: string;
  /** Set only for a picture added in this edit (not saved yet). */
  data?: string;
}

export default function PostEditor() {
  const { query } = useRoute();
  const id = query.get("id");
  const post = useRecord("posts", id);
  const imageIds = (post?.images ?? []).map((i) => i.id).join(",");
  const thumbs = useLiveQuery(async () => {
    if (!post) return new Map<string, string>();
    const rows = await getDb().postImages.bulkGet(post.images.map((i) => i.id));
    return new Map(rows.filter((r) => r && !r.deleted).map((r) => [r!.id, r!.thumb || r!.data]));
  }, [post?.id, imageIds]);

  if (id && (post === undefined || thumbs === undefined)) return <Loading />;
  if (id && post === null) {
    return (
      <Empty title="লেখাটি পাওয়া যায়নি">
        <Button className="mt-3" onClick={() => navigate("/posts")}>
          তালিকায় ফিরুন
        </Button>
      </Empty>
    );
  }
  return <EditorForm key={post?.id ?? "new"} post={post ?? null} thumbs={thumbs ?? new Map()} />;
}

function EditorForm({ post, thumbs }: { post: Post | null; thumbs: Map<string, string> }) {
  const { user } = useApp();
  const { toast, confirm } = useUi();
  const link = useCloudLink();
  const [postId] = useState(() => post?.id ?? newId());
  const [f, setF] = useState<Fields>(() => ({
    kind: post?.kind ?? "event",
    title: post?.title ?? "",
    summary: post?.summary ?? "",
    body: post?.body ?? "",
    date: post?.date || todayISO(),
    eventDate: post?.eventDate ?? "",
    eventTime: post?.eventTime ?? "",
    place: post?.place ?? "",
    author: post?.author ?? (post ? "" : user.name),
    published: post?.published ?? true,
  }));
  // Pictures whose record has not arrived on this device yet are kept as they are, without a preview.
  const [imgs, setImgs] = useState<Img[]>(() => (post?.images ?? []).map((i) => ({ id: i.id, caption: i.caption ?? "", thumb: thumbs.get(i.id) ?? "" })));
  const [savedKey, setSavedKey] = useState(() => key(f, imgs));
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState<{ done: number; total: number } | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const dirty = key(f, imgs) !== savedKey;

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const set = <K extends keyof Fields>(k: K, v: Fields[K]) => setF((p) => ({ ...p, [k]: v }));
  const setImg = (i: number, patch: Partial<Img>) => setImgs((list) => list.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const moveImg = (i: number, to: number) =>
    setImgs((list) => {
      if (to < 0 || to >= list.length) return list;
      const next = list.slice();
      const [it] = next.splice(i, 1);
      next.splice(to, 0, it);
      return next;
    });

  async function addFiles(files: File[]) {
    const pictures = files.filter((file) => file.type.startsWith("image/"));
    if (pictures.length === 0) return files.length > 0 && toast("শুধু ছবি ফাইল দিন", "error");
    const room = POST_LIMITS.images - imgs.length;
    if (room <= 0) return toast(`একটি লেখায় সর্বোচ্চ ${bnDigits(POST_LIMITS.images)}টি ছবি দেওয়া যায়`, "error");
    const take = pictures.slice(0, room);
    if (take.length < pictures.length) toast(`সর্বোচ্চ ${bnDigits(POST_LIMITS.images)}টি ছবি — প্রথম ${bnDigits(take.length)}টি নেওয়া হলো`, "info");
    setAdding({ done: 0, total: take.length });
    let failed = 0;
    for (const file of take) {
      try {
        const { data, thumb } = await preparePhoto(file, { maxChars: POST_LIMITS.imageChars, thumbChars: POST_LIMITS.thumbChars });
        setImgs((list) => [...list, { id: newId(), caption: "", thumb, data }]);
      } catch (err) {
        failed++;
        if (take.length === 1) toast(errorText(err), "error");
      }
      setAdding((a) => a && { ...a, done: a.done + 1 });
    }
    setAdding(null);
    if (failed > 0 && take.length > 1) toast(`${bnDigits(failed)}টি ছবি পড়া যায়নি — JPG বা PNG ছবি দিন`, "error");
  }

  async function submit() {
    const title = f.title.trim();
    if (!title) return toast("শিরোনাম দিন", "error");
    if (!isISODate(f.date)) return toast("সঠিক তারিখ দিন", "error");
    if (f.eventDate && !isISODate(f.eventDate)) return toast("অনুষ্ঠানের সঠিক তারিখ দিন", "error");
    if (!f.body.trim() && imgs.length === 0) return toast("লেখা বা ছবি দিন", "error");
    if (adding) return toast("ছবি প্রস্তুত হওয়া পর্যন্ত অপেক্ষা করুন", "info");
    setBusy(true);
    try {
      const fresh = imgs.filter((i) => i.data);
      // Pictures first, so the post never points at a picture that is not stored.
      if (fresh.length) await saveMany("postImages", fresh.map((i) => ({ id: i.id, postId, data: i.data!, thumb: i.thumb })));
      const clean: Fields = {
        ...f,
        title,
        summary: f.summary.trim(),
        body: f.body.trim(),
        eventDate: f.kind === "blog" ? "" : f.eventDate,
        eventTime: f.kind === "blog" ? "" : f.eventTime.trim(),
        place: f.kind === "blog" ? "" : f.place.trim(),
        author: f.author.trim(),
      };
      const images = imgs.map((i) => ({ id: i.id, caption: i.caption.trim() }));
      await save("posts", { id: postId, ...clean, images });
      const removed = (post?.images ?? []).map((i) => i.id).filter((rid) => !imgs.some((i) => i.id === rid));
      if (removed.length) await removeMany("postImages", removed, { data: "", thumb: "" });
      const kept = imgs.map((i) => ({ ...i, caption: i.caption.trim(), data: undefined }));
      setF(clean);
      setImgs(kept);
      setSavedKey(key(clean, kept));
      toast(clean.published ? (link?.linked ? "সংরক্ষণ হয়েছে — সার্ভারে ব্যাকআপ হলেই ওয়েবসাইটে দেখা যাবে" : "সংরক্ষণ হয়েছে") : "খসড়া হিসেবে সংরক্ষণ হয়েছে");
      navigate("/posts");
    } catch (err) {
      toast(errorText(err), "error");
    } finally {
      setBusy(false);
    }
  }

  async function leave() {
    if (dirty && !(await confirm({ title: "পরিবর্তন সংরক্ষণ হয়নি", message: "সংরক্ষণ না করেই বের হবেন? এখানকার পরিবর্তন বাদ যাবে।", confirmLabel: "বের হন", danger: true }))) return;
    navigate("/posts");
  }

  const isBlog = f.kind === "blog";

  return (
    <div>
      <PageHeader
        title={post ? "লেখা এডিট" : "নতুন লেখা"}
        subtitle="কর্মসূচি, ইভেন্ট বা ব্লগ — ছবিসহ"
        actions={
          <>
            <Button onClick={() => void leave()}>বাতিল</Button>
            <Button variant="primary" busy={busy} disabled={!!adding} onClick={() => void submit()}>
              সংরক্ষণ
            </Button>
          </>
        }
      />
      {f.published && <WebsiteCloudHint link={link} what="এই লেখা" />}

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-4">
          <Card>
            <div className="grid gap-3">
              <Field label="শিরোনাম" required>
                <Input value={f.title} onChange={(e) => set("title", e.target.value)} maxLength={POST_LIMITS.title} placeholder="যেমন: বার্ষিক ক্রীড়া প্রতিযোগিতা ২০২৬" autoFocus={!post} />
              </Field>
              <Field label="সংক্ষিপ্ত বিবরণ" hint="তালিকায় ও শেয়ার করলে দেখাবে; খালি রাখলে লেখার শুরু থেকে নেওয়া হবে">
                <Textarea rows={2} value={f.summary} onChange={(e) => set("summary", e.target.value)} maxLength={POST_LIMITS.summary} />
              </Field>
              <Field label="বিস্তারিত লেখা" hint="নতুন অনুচ্ছেদের আগে একটি ফাঁকা লাইন দিন">
                <Textarea rows={14} value={f.body} onChange={(e) => set("body", e.target.value)} maxLength={POST_LIMITS.body} className="leading-relaxed" />
              </Field>
            </div>
          </Card>

          <Card
            title={`ছবি (${bnDigits(imgs.length)}/${bnDigits(POST_LIMITS.images)})`}
            actions={
              <label className={cn("btn btn-secondary btn-sm cursor-pointer", (adding || imgs.length >= POST_LIMITS.images) && "pointer-events-none opacity-50")}>
                ছবি যোগ করুন
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    const files = Array.from(e.target.files ?? []);
                    e.target.value = "";
                    void addFiles(files);
                  }}
                />
              </label>
            }
          >
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                void addFiles(Array.from(e.dataTransfer.files));
              }}
              className={cn("rounded", dragOver && "ring-2 ring-brand-400 ring-offset-2")}
            >
              {adding && (
                <p className="mb-3 text-sm text-muted" role="status">
                  ছবি প্রস্তুত হচ্ছে… {bnDigits(adding.done)}/{bnDigits(adding.total)}
                </p>
              )}
              {imgs.length === 0 ? (
                <p className="rounded border border-dashed border-line p-6 text-center text-sm text-muted">
                  “ছবি যোগ করুন” চাপুন, অথবা ছবি এখানে টেনে আনুন। একসাথে কয়েকটি ছবি দেওয়া যায়; প্রথম ছবিটি প্রচ্ছদ হবে।
                </p>
              ) : (
                <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {imgs.map((img, i) => (
                    <li key={img.id} className="rounded border border-line bg-paper p-2">
                      <div className="relative">
                        {img.thumb ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={img.thumb} alt="" className="aspect-[4/3] w-full rounded object-cover" />
                        ) : (
                          <span className="flex aspect-[4/3] w-full items-center justify-center rounded bg-white text-center text-xs text-muted">ছবিটি এখনো এই ডিভাইসে আসেনি</span>
                        )}
                        {i === 0 && <span className="badge absolute left-1.5 top-1.5 bg-accent-500 text-white">প্রচ্ছদ</span>}
                      </div>
                      <Input className="mt-2 !text-sm" value={img.caption} onChange={(e) => setImg(i, { caption: e.target.value })} maxLength={POST_LIMITS.caption} placeholder="ছবির বিবরণ (ঐচ্ছিক)" aria-label={`ছবি ${bnDigits(i + 1)}-এর বিবরণ`} />
                      <div className="mt-1.5 flex flex-wrap items-center gap-1">
                        <Button size="sm" variant="ghost" disabled={i === 0} onClick={() => moveImg(i, i - 1)} aria-label="আগে নিন">
                          ←
                        </Button>
                        <Button size="sm" variant="ghost" disabled={i === imgs.length - 1} onClick={() => moveImg(i, i + 1)} aria-label="পরে নিন">
                          →
                        </Button>
                        {i > 0 && (
                          <Button size="sm" variant="ghost" onClick={() => moveImg(i, 0)}>
                            প্রচ্ছদ করুন
                          </Button>
                        )}
                        <Button size="sm" variant="ghost" className="ml-auto text-accent-600" onClick={() => setImgs((list) => list.filter((x) => x.id !== img.id))}>
                          সরান
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
        </div>

        <div className="space-y-4">
          <Card title="প্রকাশ">
            <div className="grid gap-3">
              <Checkbox label="স্কুলের ওয়েবসাইটে প্রকাশ করুন (সবাই দেখতে পাবে)" checked={f.published} onChange={(v) => set("published", v)} />
              {!f.published && <p className="-mt-1 text-xs text-muted">খসড়া — শুধু এই সফটওয়্যারে দেখা যাবে।</p>}
              <Field label="ধরন">
                <Select value={f.kind} onChange={(e) => set("kind", e.target.value as PostKind)} options={POST_KINDS.map((k) => ({ value: k.value, label: k.label }))} />
              </Field>
              <Field label="লেখার তারিখ" hint="তালিকা এই তারিখ অনুযায়ী সাজানো হয়">
                <Input type="date" value={f.date} onChange={(e) => set("date", e.target.value)} />
              </Field>
              <Field label="লেখক" hint="খালি রাখলে দেখাবে না">
                <Input value={f.author} onChange={(e) => set("author", e.target.value)} maxLength={200} />
              </Field>
            </div>
          </Card>

          {!isBlog && (
            <Card title={f.kind === "event" ? "ইভেন্টের তথ্য" : "কর্মসূচির তথ্য"}>
              <div className="grid gap-3">
                <Field label="তারিখ" hint="আগামী তারিখ দিলে ওয়েবসাইটে “আসন্ন” দেখাবে">
                  <Input type="date" value={f.eventDate} onChange={(e) => set("eventDate", e.target.value)} />
                </Field>
                <Field label="সময়">
                  <Input value={f.eventTime} onChange={(e) => set("eventTime", e.target.value)} maxLength={100} placeholder="যেমন: সকাল ১০টা" />
                </Field>
                <Field label="স্থান">
                  <Input value={f.place} onChange={(e) => set("place", e.target.value)} maxLength={200} placeholder="যেমন: স্কুল মাঠ" />
                </Field>
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

/** Compares form state for unsaved changes (picture data is identified by its id). */
function key(f: Fields, imgs: Img[]): string {
  return JSON.stringify([f, imgs.map((i) => [i.id, i.caption])]);
}
