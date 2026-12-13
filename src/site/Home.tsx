import Link from "next/link";
import { connection } from "next/server";
import { bnDate, bnDigits } from "@/lib/bn";
import { todayInDhaka } from "@/lib/posts";
import { SiteFooter, SiteHeader } from "./Chrome";
import { getSite, logoUrl } from "./data";
import { PostCard } from "./PostCard";

/** The school's public home page (website build only). */
export default async function Home() {
  await connection();
  const site = await getSite();
  const { school: s, site: c } = site;
  const notices = c.showNotices ? site.notices.slice(0, 6) : [];
  const latest = notices[0];
  const facts = [s.eiin && `EIIN: ${bnDigits(s.eiin)}`, s.established && `স্থাপিত: ${bnDigits(s.established)}`].filter(Boolean) as string[];
  const resultsOpen = c.showResults && site.exams.length > 0;
  const posts = c.showPosts ? site.posts : [];
  const stats = c.showStats && site.live ? [
    { label: "শিক্ষার্থী", value: site.stats.students },
    { label: "শিক্ষক", value: site.stats.teachers },
    { label: "শ্রেণি", value: site.stats.classes },
  ].filter((x) => x.value > 0) : [];
  const contact = [
    { label: "ঠিকানা", value: s.address },
    { label: "ফোন", value: s.phone && bnDigits(s.phone), href: s.phone && `tel:${s.phone}` },
    { label: "ইমেইল", value: s.email, href: s.email && `mailto:${s.email}` },
    { label: "অফিস সময়", value: c.officeHours },
  ].filter((x) => x.value);

  return (
    <div className="min-h-screen bg-paper">
      <SiteHeader site={site} active="home" />

      <section className="border-b-4 border-gold-500 bg-brand-900 text-white" style={{ backgroundImage: "radial-gradient(circle at 12% 20%, #0f6b47 0, transparent 45%), radial-gradient(circle at 92% 85%, #084630 0, transparent 40%)" }}>
        <div className="mx-auto flex max-w-6xl flex-col items-center gap-6 px-4 py-12 text-center md:flex-row md:py-16 md:text-left">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logoUrl(site)} alt="" width={128} height={128} className="h-24 w-24 shrink-0 rounded-full bg-white object-contain p-1.5 shadow-lg md:h-32 md:w-32" />
          <div className="min-w-0">
            <h1 className="text-3xl leading-tight text-white md:text-5xl">{s.name}</h1>
            {s.nameEn && <p className="mt-1 text-lg text-brand-100">{s.nameEn}</p>}
            {(facts.length > 0 || s.address) && (
              <p className="mt-4 flex flex-wrap justify-center gap-2 text-sm md:justify-start">
                {[...facts, s.address].filter(Boolean).map((f) => (
                  <span key={f} className="rounded border border-brand-400/50 px-3 py-0.5 text-brand-100">
                    {f}
                  </span>
                ))}
              </p>
            )}
            {c.motto && <p className="mt-4 text-xl font-semibold text-[#f3d27a]">{c.motto}</p>}
            <div className="mt-6 flex flex-wrap justify-center gap-3 md:justify-start">
              {resultsOpen && (
                <Link href="/result" className="btn btn-danger !px-6 !py-2.5 text-base no-underline">
                  ফলাফল দেখুন
                </Link>
              )}
              {c.showNotices && (
                <Link href="/notices" className="btn !border-white/60 !bg-transparent !px-6 !py-2.5 text-base text-white no-underline hover:!bg-white/10">
                  নোটিশ বোর্ড
                </Link>
              )}
            </div>
          </div>
        </div>
      </section>

      {latest && (
        <div className="border-b border-line bg-white">
          <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2 text-sm">
            <span className="badge shrink-0 bg-accent-500 text-white">সর্বশেষ</span>
            <Link href={`/notices#n-${latest.id}`} className="truncate font-medium">
              {latest.title}
            </Link>
            <span className="ml-auto hidden shrink-0 text-xs text-muted sm:inline">{bnDate(latest.date)}</span>
          </div>
        </div>
      )}

      {stats.length > 0 && (
        <div className="mx-auto mt-6 grid max-w-6xl gap-3 px-4" style={{ gridTemplateColumns: `repeat(${stats.length}, minmax(0, 1fr))` }}>
          {stats.map((x) => (
            <div key={x.label} className="card relative overflow-hidden p-4 text-center">
              <span className="absolute inset-x-0 top-0 h-1 bg-brand-600" />
              <p className="text-2xl font-bold text-brand-900 md:text-3xl">{bnDigits(x.value)}</p>
              <p className="text-sm text-muted">{x.label}</p>
            </div>
          ))}
        </div>
      )}

      <main className="mx-auto mt-6 grid max-w-6xl gap-6 px-4 lg:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-6">
          {c.about && (
            <section className="card p-5 md:p-6">
              <h2 className="border-b border-line pb-2 text-xl text-brand-900">আমাদের পরিচিতি</h2>
              <p className="mt-3 whitespace-pre-line leading-relaxed">{c.about}</p>
            </section>
          )}
          {c.headMessage && (
            <section className="card p-5 md:p-6">
              <h2 className="border-b border-line pb-2 text-xl text-brand-900">{s.headTitle || "প্রতিষ্ঠান প্রধান"}ের বাণী</h2>
              <div className="mt-4 flex flex-col gap-4 sm:flex-row">
                {s.headPhotoVersion && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`/media/school/head?v=${s.headPhotoVersion}`} alt={s.headName} width={120} height={150} className="h-36 w-28 shrink-0 self-center rounded border border-line object-cover sm:self-start" />
                )}
                <div className="min-w-0">
                  <p className="whitespace-pre-line leading-relaxed">{c.headMessage}</p>
                  {s.headName && (
                    <p className="mt-3 font-semibold text-brand-900">
                      {s.headName}
                      <span className="block text-sm font-normal text-muted">{s.headTitle}</span>
                    </p>
                  )}
                </div>
              </div>
            </section>
          )}
          {c.sections.map((sec) => (
            <section key={sec.id} className="card p-5 md:p-6">
              {sec.title && <h2 className="border-b border-line pb-2 text-xl text-brand-900">{sec.title}</h2>}
              {sec.body && <p className="mt-3 whitespace-pre-line leading-relaxed">{sec.body}</p>}
            </section>
          ))}
          {!c.about && !c.headMessage && c.sections.length === 0 && (
            <section className="card p-6 text-center text-muted">{s.name}-এর ওয়েবসাইটে স্বাগতম।</section>
          )}
        </div>

        <aside className="space-y-6">
          {c.showNotices && (
            <section className="card overflow-hidden">
              <h2 className="bg-brand-800 px-4 py-2.5 text-base text-white">নোটিশ বোর্ড</h2>
              {notices.length === 0 ? (
                <p className="p-4 text-sm text-muted">এই মুহূর্তে কোনো নোটিশ নেই।</p>
              ) : (
                <ul className="divide-y divide-line">
                  {notices.map((n) => (
                    <li key={n.id} className="px-4 py-2.5">
                      <Link href={`/notices#n-${n.id}`} className="block text-sm font-medium leading-snug no-underline hover:underline">
                        {n.pinned && <span className="badge mr-1.5 bg-accent-500 text-white">জরুরি</span>}
                        {n.title}
                      </Link>
                      <span className="text-xs text-muted">{bnDate(n.date)}</span>
                    </li>
                  ))}
                </ul>
              )}
              <Link href="/notices" className="block border-t border-line px-4 py-2 text-right text-sm no-underline hover:bg-brand-50">
                সব নোটিশ →
              </Link>
            </section>
          )}

          {resultsOpen && (
            <section className="card p-4">
              <h2 className="text-base text-brand-900">পরীক্ষার ফলাফল</h2>
              <ul className="mt-2 space-y-1 text-sm">
                {site.exams.slice(0, 4).map((e) => (
                  <li key={e.id}>
                    <Link href={`/result?exam=${encodeURIComponent(e.id)}`}>
                      {e.name} {bnDigits(e.year)}
                    </Link>
                  </li>
                ))}
              </ul>
              <Link href="/result" className="btn btn-primary mt-3 w-full no-underline">
                রোল ও আইডি দিয়ে ফলাফল দেখুন
              </Link>
            </section>
          )}

          <section id="contact" className="card scroll-mt-16 p-4">
            <h2 className="text-base text-brand-900">যোগাযোগ</h2>
            <dl className="mt-2 space-y-2 text-sm">
              {contact.map((x) => (
                <div key={x.label}>
                  <dt className="text-xs text-muted">{x.label}</dt>
                  <dd className="break-words font-medium">{x.href ? <a href={x.href}>{x.value}</a> : x.value}</dd>
                </div>
              ))}
            </dl>
            {c.mapUrl && (
              <a href={c.mapUrl} target="_blank" rel="noopener noreferrer nofollow" className="btn btn-secondary mt-3 w-full no-underline">
                মানচিত্রে দেখুন
              </a>
            )}
          </section>
        </aside>
      </main>

      {posts.length > 0 && (
        <section className="mx-auto mt-8 max-w-6xl px-4" aria-labelledby="posts-title">
          <div className="mb-4 flex items-end justify-between gap-3 border-b-2 border-brand-800 pb-2">
            <h2 id="posts-title" className="text-xl text-brand-900 md:text-2xl">
              সাম্প্রতিক কার্যক্রম
            </h2>
            <Link href="/posts" className="text-sm no-underline hover:underline">
              সব দেখুন →
            </Link>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {posts.map((p) => (
              <PostCard key={p.id} post={p} today={todayInDhaka()} />
            ))}
          </div>
        </section>
      )}

      <SiteFooter site={site} />
    </div>
  );
}
