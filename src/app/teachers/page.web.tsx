import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { nameInitial } from "@/lib/bn";
import { PageTitle, SiteFooter, SiteHeader } from "@/site/Chrome";
import { getSite, getTeachers } from "@/site/data";

export const metadata: Metadata = { title: "শিক্ষকমণ্ডলী" };

export default async function TeachersPage() {
  await connection();
  const [site, teachers] = await Promise.all([getSite(), getTeachers()]);
  if (!site.site.showTeachers) notFound();
  return (
    <div className="min-h-screen bg-paper">
      <SiteHeader site={site} active="teachers" />
      <PageTitle title="শিক্ষকমণ্ডলী" subtitle={site.school.name} />
      <main className="mx-auto max-w-6xl px-4 py-6">
        {teachers.length === 0 ? (
          <div className="card p-8 text-center text-muted">শিক্ষকদের তালিকা এখনো যোগ করা হয়নি।</div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {teachers.map((t) => (
              <div key={t.id} className="card flex flex-col items-center p-4 text-center">
                {t.photoVersion ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`/media/staff/${encodeURIComponent(t.id)}?v=${t.photoVersion}`} alt={t.name} width={112} height={112} loading="lazy" className="h-24 w-24 rounded-full border border-line object-cover md:h-28 md:w-28" />
                ) : (
                  <span aria-hidden className="flex h-24 w-24 items-center justify-center rounded-full border border-line bg-brand-50 text-3xl font-bold text-brand-700 md:h-28 md:w-28">
                    {nameInitial(t.name)}
                  </span>
                )}
                <p className="mt-3 font-semibold leading-snug text-brand-900">{t.name}</p>
                {t.designation && <p className="text-sm">{t.designation}</p>}
                {t.subject && <p className="mt-1 text-xs text-muted">বিষয়: {t.subject}</p>}
                {t.qualification && <p className="text-xs text-muted">{t.qualification}</p>}
              </div>
            ))}
          </div>
        )}
      </main>
      <SiteFooter site={site} />
    </div>
  );
}
