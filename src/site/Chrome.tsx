import Link from "next/link";
import { bnDigits } from "@/lib/bn";
import { SOFTWARE_NAME } from "@/lib/constants";
import { logoUrl, type SiteData } from "./data";

export type SitePage = "home" | "notices" | "posts" | "teachers" | "result";

function navItems(site: SiteData) {
  return [
    { key: "home", href: "/", label: "প্রথম পাতা", show: true },
    { key: "notices", href: "/notices", label: "নোটিশ বোর্ড", show: site.site.showNotices },
    { key: "posts", href: "/posts", label: "কার্যক্রম", show: site.site.showPosts },
    { key: "teachers", href: "/teachers", label: "শিক্ষকমণ্ডলী", show: site.site.showTeachers },
    { key: "result", href: "/result", label: "ফলাফল", show: site.site.showResults },
    { key: "contact", href: "/#contact", label: "যোগাযোগ", show: true },
  ].filter((n) => n.show);
}

export function SiteHeader({ site, active }: { site: SiteData; active?: SitePage }) {
  const s = site.school;
  return (
    <header className="no-print">
      <div className="bg-brand-950 text-xs text-brand-200">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-1.5">
          {s.eiin && <span>EIIN: {bnDigits(s.eiin)}</span>}
          {s.phone && (
            <a href={`tel:${s.phone}`} className="text-brand-100 no-underline hover:underline">
              ফোন: {bnDigits(s.phone)}
            </a>
          )}
          {s.email && (
            <a href={`mailto:${s.email}`} className="hidden text-brand-100 no-underline hover:underline sm:inline">
              {s.email}
            </a>
          )}
          <Link href="/app" className="ml-auto text-brand-100 no-underline hover:underline" prefetch={false}>
            শিক্ষক ও অফিস লগইন →
          </Link>
        </div>
      </div>
      <div className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 md:py-4">
          <Link href="/" className="flex min-w-0 items-center gap-3 no-underline">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={logoUrl(site)} alt="" width={64} height={64} className="h-12 w-12 shrink-0 object-contain md:h-16 md:w-16" />
            <span className="min-w-0 leading-tight">
              <span className="block text-lg font-bold text-brand-900 md:text-2xl">{s.name}</span>
              {s.nameEn && <span className="block truncate text-xs text-muted md:text-sm">{s.nameEn}</span>}
              {s.address && <span className="hidden truncate text-xs text-muted md:block">{s.address}</span>}
            </span>
          </Link>
        </div>
      </div>
      <nav className="z-20 border-b-4 sm:sticky sm:top-0 border-accent-500 bg-brand-800 shadow-sm">
        <div className="mx-auto flex max-w-6xl flex-wrap gap-0.5 px-2 text-sm max-sm:justify-center">
          {navItems(site).map((n) => (
            <Link
              key={n.key}
              href={n.href}
              className={`shrink-0 whitespace-nowrap px-3 py-2.5 font-medium no-underline transition-colors ${active === n.key ? "bg-brand-950 text-white" : "text-brand-50 hover:bg-brand-700"}`}
            >
              {n.label}
            </Link>
          ))}
        </div>
      </nav>
    </header>
  );
}

export function SiteFooter({ site }: { site: SiteData }) {
  const s = site.school;
  return (
    <footer className="no-print mt-12 border-t-4 border-accent-500 bg-brand-950 text-brand-200">
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 text-sm md:grid-cols-3">
        <div>
          <p className="text-base font-semibold text-white">{s.name}</p>
          {s.address && <p className="mt-1">{s.address}</p>}
          {s.eiin && <p className="mt-1">EIIN: {bnDigits(s.eiin)}</p>}
        </div>
        <div>
          <p className="font-semibold text-white">যোগাযোগ</p>
          {s.phone && (
            <p className="mt-1">
              <a href={`tel:${s.phone}`} className="text-brand-100">
                {bnDigits(s.phone)}
              </a>
            </p>
          )}
          {s.email && (
            <p className="mt-1 break-all">
              <a href={`mailto:${s.email}`} className="text-brand-100">
                {s.email}
              </a>
            </p>
          )}
          {site.site.officeHours && <p className="mt-1">অফিস সময়: {site.site.officeHours}</p>}
        </div>
        <div>
          <p className="font-semibold text-white">দ্রুত লিংক</p>
          <ul className="mt-1 space-y-1">
            {navItems(site)
              .filter((n) => n.key !== "home")
              .map((n) => (
                <li key={n.key}>
                  <Link href={n.href} className="text-brand-100">
                    {n.label}
                  </Link>
                </li>
              ))}
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10">
        <p className="mx-auto max-w-6xl px-4 py-3 text-xs text-brand-300">
          © {bnDigits(new Date().getFullYear())} {s.name} · সফটওয়্যার: {SOFTWARE_NAME}
        </p>
      </div>
    </footer>
  );
}

/** Title bar at the top of inner pages. */
export function PageTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="no-print border-b border-line bg-white">
      <div className="mx-auto max-w-6xl px-4 py-6">
        <h1 className="text-2xl text-brand-900 md:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
    </div>
  );
}
