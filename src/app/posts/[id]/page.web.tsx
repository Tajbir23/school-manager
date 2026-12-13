import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { bnDateLong } from "@/lib/bn";
import { isUpcoming, postKindLabel, todayInDhaka } from "@/lib/posts";
import { SiteFooter, SiteHeader } from "@/site/Chrome";
import { getPost, getPosts, getSite, postImageUrl } from "@/site/data";
import { PostCard } from "@/site/PostCard";
import { PostMedia } from "@/site/PostMedia";

type Props = { params: Promise<{ id: string }> };

/** This site's own address, for link previews (og:image needs a full URL). */
async function siteOrigin(): Promise<URL | undefined> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  if (!/^[a-z0-9.-]+(:\d{1,5})?$/i.test(host)) return undefined;
  const local = /^(localhost|127\.0\.0\.1)(:|$)/.test(host);
  const proto = h.get("x-forwarded-proto") === "http" || local ? "http" : "https";
  return new URL(`${proto}://${host}`);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const [site, post] = await Promise.all([getSite(), getPost(id)]);
  if (!post || !site.site.showPosts) return { title: "পাতাটি পাওয়া যায়নি" };
  return {
    metadataBase: await siteOrigin(),
    title: post.title,
    description: post.excerpt || undefined,
    openGraph: {
      type: "article",
      title: post.title,
      description: post.excerpt || undefined,
      siteName: site.school.name,
      images: post.cover ? [postImageUrl(post.cover)] : undefined,
    },
  };
}

export default async function PostPage({ params }: Props) {
  await connection();
  const { id } = await params;
  const [site, post, all] = await Promise.all([getSite(), getPost(id), getPosts()]);
  if (!site.site.showPosts || !post) notFound();
  const today = todayInDhaka();
  const upcoming = isUpcoming(post, today);
  const media = post.images.map((img) => ({ full: postImageUrl(img), thumb: postImageUrl(img, "thumb"), caption: img.caption }));
  const paragraphs = post.body.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const facts = post.kind === "blog" ? [] : [
    { label: "তারিখ", value: post.eventDate ? bnDateLong(post.eventDate) : "" },
    { label: "সময়", value: post.eventTime },
    { label: "স্থান", value: post.place },
  ].filter((x) => x.value);
  const more = all.filter((p) => p.id !== post.id).slice(0, 3);

  return (
    <div className="min-h-screen bg-paper">
      <SiteHeader site={site} active="posts" />
      <div className="border-b border-line bg-white">
        <div className="mx-auto max-w-4xl px-4 py-6">
          <nav aria-label="অবস্থান" className="text-sm text-muted">
            <Link href="/posts">কার্যক্রম ও ব্লগ</Link>
            <span className="mx-1.5">›</span>
            <Link href={`/posts?kind=${post.kind}`}>{postKindLabel(post.kind)}</Link>
          </nav>
          <h1 className="mt-2 text-2xl leading-snug text-brand-900 md:text-3xl">{post.title}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
            <span className="badge bg-brand-100 text-brand-800">{postKindLabel(post.kind)}</span>
            {upcoming && <span className="badge bg-accent-500 text-white">আসন্ন</span>}
            {post.date && <span>প্রকাশ: {bnDateLong(post.date)}</span>}
            {post.author && <span>লিখেছেন: {post.author}</span>}
          </p>
        </div>
      </div>

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-6">
        <article className="card space-y-5 p-4 md:p-6">
          <PostMedia images={media} title={post.title} variant="cover" />

          {facts.length > 0 && (
            <dl className="grid gap-3 rounded border-l-4 border-gold-500 bg-[#fdf6e3] p-4 sm:grid-cols-3">
              {facts.map((f) => (
                <div key={f.label}>
                  <dt className="text-xs text-muted">{f.label}</dt>
                  <dd className="font-semibold text-brand-900">{f.value}</dd>
                </div>
              ))}
            </dl>
          )}

          {post.summary && <p className="text-lg leading-relaxed text-brand-900">{post.summary}</p>}

          {paragraphs.length > 0 && (
            <div className="space-y-4 text-[17px] leading-relaxed">
              {paragraphs.map((p, i) => (
                <p key={i} className="whitespace-pre-line">
                  {p}
                </p>
              ))}
            </div>
          )}

          {media.length > 1 && (
            <section>
              <h2 className="mb-3 border-b border-line pb-2 text-lg text-brand-900">ছবি</h2>
              <PostMedia images={media} title={post.title} variant="gallery" />
            </section>
          )}
        </article>

        {more.length > 0 && (
          <section>
            <div className="mb-3 flex items-end justify-between gap-3">
              <h2 className="text-xl text-brand-900">আরও পড়ুন</h2>
              <Link href="/posts" className="text-sm">
                সব দেখুন →
              </Link>
            </div>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {more.map((p) => (
                <PostCard key={p.id} post={p} today={today} />
              ))}
            </div>
          </section>
        )}

        <p className="text-sm">
          <Link href="/posts">← সব কার্যক্রম ও ব্লগ</Link>
        </p>
      </main>
      <SiteFooter site={site} />
    </div>
  );
}
