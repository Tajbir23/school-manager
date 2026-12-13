import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { bnDateLong } from "@/lib/bn";
import { PageTitle, SiteFooter, SiteHeader } from "@/site/Chrome";
import { getNotices, getSite } from "@/site/data";

export const metadata: Metadata = { title: "নোটিশ বোর্ড" };

export default async function NoticesPage() {
  await connection();
  const [site, notices] = await Promise.all([getSite(), getNotices()]);
  if (!site.site.showNotices) notFound();
  return (
    <div className="min-h-screen bg-paper">
      <SiteHeader site={site} active="notices" />
      <PageTitle title="নোটিশ বোর্ড" subtitle={`${site.school.name}-এর সকল বিজ্ঞপ্তি`} />
      <main className="mx-auto max-w-4xl space-y-4 px-4 py-6">
        {notices.length === 0 ? (
          <div className="card p-8 text-center text-muted">এই মুহূর্তে কোনো নোটিশ নেই।</div>
        ) : (
          notices.map((n) => (
            <article key={n.id} id={`n-${n.id}`} className={`card scroll-mt-16 p-5 ${n.pinned ? "border-l-4 border-l-accent-500" : ""}`}>
              <h2 className="text-lg text-brand-900">
                {n.pinned && <span className="badge mr-2 bg-accent-500 align-middle text-white">জরুরি</span>}
                {n.title}
              </h2>
              <p className="text-xs text-muted">তারিখ: {bnDateLong(n.date)}</p>
              {n.body && <p className="mt-3 whitespace-pre-line leading-relaxed">{n.body}</p>}
            </article>
          ))
        )}
      </main>
      <SiteFooter site={site} />
    </div>
  );
}
