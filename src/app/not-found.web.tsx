import type { Metadata } from "next";
import Link from "next/link";
import { SCHOOL, SCHOOL_LOGO } from "@/lib/school";

export const metadata: Metadata = { title: "পাতাটি পাওয়া যায়নি" };

/**
 * Shown for any unknown address and for hidden pages. It is sent along with every page, so it uses only
 * the school's built-in details and never the database.
 */
export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-paper px-4 py-10">
      <div className="card w-full max-w-md p-8 text-center">
        <Link href="/" className="inline-flex flex-col items-center gap-2 no-underline">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={SCHOOL_LOGO} alt="" width={64} height={64} className="h-16 w-16 object-contain" />
          <span className="text-lg font-bold text-brand-900">{SCHOOL.name}</span>
        </Link>
        <p className="mt-6 text-5xl font-bold text-brand-800">৪০৪</p>
        <h1 className="mt-2 text-xl">পাতাটি পাওয়া যায়নি</h1>
        <p className="mt-2 text-sm text-muted">ঠিকানাটি ভুল হতে পারে, অথবা পাতাটি সরিয়ে ফেলা হয়েছে।</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Link href="/" className="btn btn-primary no-underline">
            প্রথম পাতা
          </Link>
          <Link href="/result" className="btn btn-secondary no-underline">
            ফলাফল দেখুন
          </Link>
          <Link href="/notices" className="btn btn-secondary no-underline">
            নোটিশ বোর্ড
          </Link>
        </div>
      </div>
    </div>
  );
}
