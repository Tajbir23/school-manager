import Link from "next/link";
import { SOFTWARE_NAME } from "@/lib/constants";
import { SCHOOL, SCHOOL_LOGO } from "@/lib/school";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3">
        <Link href="/" className="flex min-w-0 items-center gap-2 no-underline">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={SCHOOL_LOGO} alt="" className="h-10 w-10 shrink-0 object-contain" />
          <span className="min-w-0 leading-tight">
            <span className="block truncate font-bold text-brand-900">{SCHOOL.name}</span>
            <span className="block truncate text-xs text-muted">{SCHOOL.nameEn}</span>
          </span>
        </Link>
        <nav className="ml-auto flex shrink-0 items-center gap-1 text-sm">
          <Link href="/#features" className="hidden rounded px-3 py-1.5 text-ink no-underline hover:bg-brand-50 md:block">
            সফটওয়্যার
          </Link>
          <Link href="/#contact" className="hidden rounded px-3 py-1.5 text-ink no-underline hover:bg-brand-50 md:block">
            যোগাযোগ
          </Link>
          <Link href="/download" className="rounded px-3 py-1.5 text-ink no-underline hover:bg-brand-50">
            ডাউনলোড
          </Link>
          <Link href="/app" className="btn btn-primary btn-sm no-underline">
            লগইন
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t-4 border-accent-500 bg-brand-950 text-brand-200">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-sm">
        <p>
          © {new Date().getFullYear()} {SCHOOL.name}
          {SCHOOL.eiin && <> · EIIN {SCHOOL.eiin}</>}
        </p>
        <p className="flex flex-wrap gap-4">
          <Link href="/download" className="text-brand-100">
            ডাউনলোড
          </Link>
          <Link href="/app" className="text-brand-100">
            ওয়েব অ্যাপ
          </Link>
          <span className="text-brand-300">সফটওয়্যার: {SOFTWARE_NAME}</span>
        </p>
      </div>
    </footer>
  );
}
