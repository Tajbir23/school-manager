"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useState } from "react";
import { bnDate, bnDigits, compareText, todayISO } from "@/lib/bn";
import { isUpcoming, POST_KINDS, postExcerpt, postKindLabel } from "@/lib/posts";
import type { Post, PostKind } from "@/lib/types";
import { getDb } from "../db";
import { useTable } from "../hooks";
import { Icon } from "../icons";
import { openExternal } from "../platform";
import { remove, removeMany } from "../repo";
import { href, navigate } from "../router";
import { Button, Empty, Input, Loading, PageHeader, Tabs, useUi } from "../ui";
import { useCloudLink, WebsiteCloudHint } from "./CloudHint";

type Filter = "all" | PostKind | "draft";

/** Programmes, events and blog posts with pictures, published to the school website. */
export default function Posts() {
  const posts = useTable("posts");
  const link = useCloudLink();
  const { confirm, toast } = useUi();
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");

  const coverIds = useMemo(() => (posts ?? []).map((p) => p.images?.[0]?.id).filter((x): x is string => !!x), [posts]);
  const thumbs = useLiveQuery(async () => {
    const rows = await getDb().postImages.bulkGet(coverIds);
    return new Map(rows.filter((r) => r && !r.deleted).map((r) => [r!.id, r!.thumb || r!.data]));
  }, [coverIds.join(",")]);

  if (!posts) return <Loading />;
  const today = todayISO();
  const count = (f: Filter) => posts.filter((p) => match(p, f)).length;
  const needle = q.trim().toLowerCase();
  const list = posts
    .filter((p) => match(p, filter) && (!needle || `${p.title} ${p.place} ${p.author}`.toLowerCase().includes(needle)))
    .sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt - a.updatedAt || compareText(a.title, b.title));

  async function del(p: Post) {
    if (!(await confirm({ title: "লেখাটি মুছবেন?", message: `“${p.title}” ও এর সব ছবি মুছে যাবে, ওয়েবসাইট থেকেও সরে যাবে।`, danger: true, confirmLabel: "মুছুন" }))) return;
    const imageIds = (p.images ?? []).map((i) => i.id);
    await remove("posts", p.id);
    if (imageIds.length) await removeMany("postImages", imageIds, { data: "", thumb: "" });
    toast("মুছে ফেলা হয়েছে");
  }

  return (
    <div>
      <PageHeader
        title="কার্যক্রম ও ব্লগ"
        subtitle="কর্মসূচি, ইভেন্ট ও ব্লগ — ছবিসহ লিখে স্কুলের ওয়েবসাইটে প্রকাশ করুন"
        actions={
          <>
            {link?.url && link.linked && <Button onClick={() => void openExternal(`${link.url}/posts`)}>ওয়েবসাইটে দেখুন</Button>}
            <Button variant="primary" onClick={() => navigate("/posts/edit")}>
              <Icon name="plus" className="h-4 w-4" />
              নতুন লেখা
            </Button>
          </>
        }
      />
      {posts.some((p) => p.published) && <WebsiteCloudHint link={link} what="প্রকাশ করা লেখা" />}

      <Tabs
        value={filter}
        onChange={setFilter}
        items={[
          { value: "all", label: `সব (${bnDigits(count("all"))})` },
          ...POST_KINDS.map((k) => ({ value: k.value as Filter, label: `${k.label} (${bnDigits(count(k.value))})` })),
          { value: "draft", label: `খসড়া (${bnDigits(count("draft"))})` },
        ]}
      />
      {posts.length > 0 && (
        <div className="mb-4 max-w-sm">
          <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="শিরোনাম, স্থান বা লেখকের নাম দিয়ে খুঁজুন" aria-label="খুঁজুন" />
        </div>
      )}

      {posts.length === 0 ? (
        <Empty title="এখনো কিছু লেখা হয়নি">
          <p className="mt-1 text-sm text-muted">বার্ষিক ক্রীড়া, বিজয় দিবস, বিজ্ঞান মেলা বা শিক্ষা সফরের মতো কর্মসূচি ও ইভেন্টের খবর ছবিসহ লিখুন। প্রকাশ করলে ওয়েবসাইটে সবাই দেখতে পাবে।</p>
          <Button variant="primary" className="mt-4" onClick={() => navigate("/posts/edit")}>
            প্রথম লেখা লিখুন
          </Button>
        </Empty>
      ) : list.length === 0 ? (
        <Empty title="কিছু পাওয়া যায়নি" />
      ) : (
        <div className="space-y-3">
          {list.map((p) => {
            const thumb = p.images?.[0] && thumbs?.get(p.images[0].id);
            return (
              <article key={p.id} className="card flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
                <a href={href("/posts/edit", { id: p.id })} className="shrink-0 no-underline">
                  {thumb ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={thumb} alt="" className="h-40 w-full rounded border border-line object-cover sm:h-20 sm:w-32" />
                  ) : (
                    <span className="flex h-20 w-full items-center justify-center rounded border border-dashed border-line text-muted sm:w-32">
                      <Icon name="image" className="h-7 w-7 opacity-50" />
                    </span>
                  )}
                </a>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="badge bg-brand-100 text-brand-800">{postKindLabel(p.kind)}</span>
                    {p.published ? <span className="badge bg-[#e3f4ea] text-[#0b6b3a]">ওয়েবসাইটে প্রকাশিত</span> : <span className="badge bg-[#fdf6e3] text-[#8a6100]">খসড়া</span>}
                    {isUpcoming(p, today) && <span className="badge bg-accent-500 text-white">আসন্ন</span>}
                  </div>
                  <h2 className="mt-1 truncate text-base">
                    <a href={href("/posts/edit", { id: p.id })} className="text-ink no-underline hover:underline">
                      {p.title}
                    </a>
                  </h2>
                  <p className="text-xs text-muted">
                    {bnDate(p.date)}
                    {p.kind !== "blog" && p.eventDate && ` · অনুষ্ঠান: ${bnDate(p.eventDate)}`}
                    {p.place && ` · ${p.place}`}
                    {(p.images?.length ?? 0) > 0 && ` · ছবি ${bnDigits(p.images.length)}টি`}
                  </p>
                  <p className="mt-1 line-clamp-1 text-sm text-muted">{postExcerpt(p.summary ?? "", p.body ?? "", 160)}</p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button size="sm" variant="ghost" onClick={() => navigate("/posts/edit", { id: p.id })}>
                    এডিট
                  </Button>
                  {p.published && link?.url && link.linked && (
                    <Button size="sm" variant="ghost" onClick={() => void openExternal(`${link.url}/posts/${p.id}`)}>
                      দেখুন
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" className="text-accent-600" onClick={() => void del(p)}>
                    মুছুন
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

function match(p: Post, f: Filter): boolean {
  if (f === "all") return true;
  if (f === "draft") return !p.published;
  return p.kind === f;
}
