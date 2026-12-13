import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { bnDigits } from "@/lib/bn";
import { isPostKind, POST_KINDS, todayInDhaka } from "@/lib/posts";
import { PageTitle, SiteFooter, SiteHeader } from "@/site/Chrome";
import { getPosts, getSite } from "@/site/data";
import { PostCard } from "@/site/PostCard";

export const metadata: Metadata = { title: "কার্যক্রম ও ব্লগ" };

const PER_PAGE = 9;

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function PostsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const [site, all, sp] = await Promise.all([getSite(), getPosts(), searchParams]);
  if (!site.site.showPosts) notFound();
  const kindParam = one(sp.kind);
  const kind = isPostKind(kindParam) ? kindParam : "";
  const list = kind ? all.filter((p) => p.kind === kind) : all;
  const pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
  const page = Math.min(pages, Math.max(1, Math.trunc(Number(one(sp.page))) || 1));
  const shown = list.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const today = todayInDhaka();
  const link = (k: string, p = 1) => {
    const q = new URLSearchParams();
    if (k) q.set("kind", k);
    if (p > 1) q.set("page", String(p));
    const qs = q.toString();
    return `/posts${qs ? `?${qs}` : ""}`;
  };
  const filters = [{ value: "", label: "সব" }, ...POST_KINDS].filter((f) => !f.value || all.some((p) => p.kind === f.value));

  return (
    <div className="min-h-screen bg-paper">
      <SiteHeader site={site} active="posts" />
      <PageTitle title="কার্যক্রম ও ব্লগ" subtitle={`${site.school.name}-এর কর্মসূচি, ইভেন্ট ও লেখা`} />
      <main className="mx-auto max-w-6xl px-4 py-6">
        {filters.length > 2 && (
          <nav aria-label="ধরন" className="mb-5 flex flex-wrap gap-2">
            {filters.map((f) => (
              <Link
                key={f.value || "all"}
                href={link(f.value)}
                aria-current={kind === f.value ? "page" : undefined}
                className={`rounded-full border px-4 py-1 text-sm no-underline ${kind === f.value ? "border-brand-800 bg-brand-800 text-white" : "border-line bg-white text-brand-900 hover:border-brand-400"}`}
              >
                {f.label}
              </Link>
            ))}
          </nav>
        )}
        {shown.length === 0 ? (
          <div className="card p-8 text-center text-muted">এখনো কিছু প্রকাশ করা হয়নি।</div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((p) => (
              <PostCard key={p.id} post={p} today={today} />
            ))}
          </div>
        )}
        {pages > 1 && (
          <nav aria-label="পাতা" className="mt-8 flex flex-wrap items-center justify-center gap-1.5">
            {page > 1 && (
              <Link href={link(kind, page - 1)} className="btn btn-secondary no-underline">
                ← আগের
              </Link>
            )}
            {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
              <Link key={n} href={link(kind, n)} aria-current={n === page ? "page" : undefined} className={`btn no-underline ${n === page ? "btn-primary" : "btn-secondary"}`}>
                {bnDigits(n)}
              </Link>
            ))}
            {page < pages && (
              <Link href={link(kind, page + 1)} className="btn btn-secondary no-underline">
                পরের →
              </Link>
            )}
          </nav>
        )}
      </main>
      <SiteFooter site={site} />
    </div>
  );
}
