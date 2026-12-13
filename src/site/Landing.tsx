import Link from "next/link";
import { SCHOOL } from "@/lib/school";
import { SiteFooter, SiteHeader } from "./Chrome";

const FEATURES: { title: string; text: string }[] = [
  { title: "শিক্ষার্থী ব্যবস্থাপনা", text: "ভর্তি, প্রোফাইল, ছবি, শ্রেণি-শাখা-রোল, প্রমোশন, আইডি কার্ড ও Excel রপ্তানি।" },
  { title: "দৈনিক হাজিরা", text: "এক ক্লিকে পুরো ক্লাসের হাজিরা, মাসিক হাজিরা শিট প্রিন্ট।" },
  { title: "বেতন ও ফি আদায়", text: "মাসভিত্তিক বেতন, ভর্তি/সেশন/পরীক্ষার ফি, হাফ-ফ্রি/ফুল-ফ্রি ছাড়, দুই কপির মানি রসিদ।" },
  { title: "বকেয়া তালিকা", text: "কার কোন মাসের বেতন বাকি — শ্রেণিভিত্তিক বকেয়া তালিকা ও মোট বকেয়া।" },
  { title: "পরীক্ষা ও ফলাফল", text: "বাংলাদেশের গ্রেডিং পদ্ধতিতে GPA, ৪র্থ বিষয়, মেধাস্থান, টেবুলেশন শিট ও মার্কশিট।" },
  { title: "শিক্ষক ও কর্মচারী", text: "শিক্ষক-কর্মচারীর তথ্য, মাসিক বেতন প্রদান ও হিসাব।" },
  { title: "আয়-ব্যয় হিসাব", text: "ক্যাশবুক, খাতভিত্তিক খরচ, মাসিক ও বার্ষিক আয়-ব্যয় বিবরণী।" },
  { title: "নোটিশ বোর্ড", text: "নোটিশ লিখুন, জরুরি নোটিশ পিন করুন, প্রিন্ট করে টাঙিয়ে দিন।" },
  { title: "ইন্টারনেট ছাড়াই চলে", text: "সব ডাটা আগে কম্পিউটার/মোবাইলেই সংরক্ষিত হয় — নেট না থাকলেও পুরো কাজ করা যায়।" },
  { title: "স্বয়ংক্রিয় ক্লাউড ব্যাকআপ", text: "নেট আসা মাত্র সব পরিবর্তন নিজে থেকেই ক্লাউডে ব্যাকআপ হয়, একাধিক ডিভাইসে একই ডাটা।" },
  { title: "স্বয়ংক্রিয় আপডেট", text: "নতুন সংস্করণ এলে অ্যাপ নিজেই আপডেট হয়ে যায় — আলাদা করে কিছু করতে হয় না।" },
  { title: "ইউজার ও অনুমতি", text: "অ্যাডমিন, হিসাবরক্ষক ও শিক্ষক — প্রত্যেকে শুধু নিজের কাজের অংশ দেখতে পান।" },
];

export default function Landing() {
  const facts = [SCHOOL.eiin && `EIIN: ${SCHOOL.eiin}`, SCHOOL.established && `স্থাপিত: ${SCHOOL.established}`].filter(Boolean);
  const contact = [
    { label: "ঠিকানা", value: SCHOOL.address },
    { label: "ফোন", value: SCHOOL.phone, href: `tel:${SCHOOL.phone}` },
    { label: "ইমেইল", value: SCHOOL.email, href: `mailto:${SCHOOL.email}` },
  ].filter((c) => c.value);

  return (
    <div className="min-h-screen bg-paper">
      <SiteHeader />
      <section className="border-b-4 border-accent-500 bg-brand-900 text-white" style={{ backgroundImage: "radial-gradient(circle at 15% 20%, #0f6b47 0, transparent 45%), radial-gradient(circle at 90% 80%, #084630 0, transparent 40%)" }}>
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 md:grid-cols-[1.2fr_1fr] md:py-20">
          <div>
            <div className="flex items-center gap-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/icon-512.png" alt="" className="h-20 w-20 shrink-0 rounded-full bg-white object-contain p-1 shadow-lg md:h-24 md:w-24" />
              <div className="min-w-0">
                <h1 className="text-3xl leading-tight text-white md:text-5xl">{SCHOOL.name}</h1>
                <p className="mt-1 text-lg text-brand-100">{SCHOOL.nameEn}</p>
              </div>
            </div>
            {(facts.length > 0 || SCHOOL.address) && (
              <p className="mt-5 flex flex-wrap gap-2 text-sm">
                {[...facts, SCHOOL.address].filter(Boolean).map((f) => (
                  <span key={f} className="rounded border border-brand-400/50 px-3 py-0.5 text-brand-100">
                    {f}
                  </span>
                ))}
              </p>
            )}
            {SCHOOL.motto && <p className="mt-5 text-xl font-semibold text-[#f3d27a]">{SCHOOL.motto}</p>}
            {SCHOOL.about && <p className="mt-3 max-w-xl text-brand-100">{SCHOOL.about}</p>}
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/download" className="btn btn-danger !px-6 !py-2.5 text-base no-underline">
                অ্যাপ ডাউনলোড
              </Link>
              <Link href="/app" className="btn !border-white/60 !bg-transparent !px-6 !py-2.5 text-base text-white no-underline hover:!bg-white/10">
                ওয়েবে লগইন
              </Link>
            </div>
            <p className="mt-4 text-sm text-brand-200">শিক্ষক ও অফিসের জন্য · Windows · Android · Linux · ওয়েব ব্রাউজার</p>
          </div>
          <div className="hidden md:block">
            <div className="rotate-1 rounded-md border border-white/20 bg-white p-4 text-ink shadow-2xl">
              <div className="mb-3 flex items-center justify-between border-b border-line pb-2">
                <span className="font-semibold text-brand-900">ড্যাশবোর্ড</span>
                <span className="chip text-xs text-brand-800">ব্যাকআপ এইমাত্র</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {[
                  ["মোট শিক্ষার্থী", "৮৪৫"],
                  ["আজকের উপস্থিতি", "৯৩%"],
                  ["আজকের আদায়", "৳ ১২,৫০০"],
                  ["এ মাসের আদায়", "৳ ৩,৪৮,২০০"],
                ].map(([k, v]) => (
                  <div key={k} className="relative overflow-hidden rounded border border-line p-3 pl-4">
                    <span className="absolute inset-y-0 left-0 w-1 bg-brand-600" />
                    <p className="text-xs text-muted">{k}</p>
                    <p className="text-lg font-semibold text-brand-950">{v}</p>
                  </div>
                ))}
              </div>
              <table className="tbl mt-3 text-xs">
                <tbody>
                  {[
                    ["ষষ্ঠ শ্রেণি", "১২৪ জন"],
                    ["সপ্তম শ্রেণি", "১১৮ জন"],
                    ["অষ্টম শ্রেণি", "১০৯ জন"],
                  ].map(([a, b]) => (
                    <tr key={a}>
                      <td>{a}</td>
                      <td className="text-right">{b}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      <section id="features" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16">
        <h2 className="text-center text-3xl">ডিজিটাল স্কুল ব্যবস্থাপনা</h2>
        <p className="mx-auto mt-2 max-w-2xl text-center text-muted">{SCHOOL.name}-এর দৈনন্দিন কাজ — সহজ, পরিচিত ও নির্ভরযোগ্য উপায়ে।</p>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="card p-5">
              <h3 className="text-lg">{f.title}</h3>
              <p className="mt-1.5 text-sm text-muted">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="border-y border-line bg-white">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-14 md:grid-cols-3">
          {[
            ["১", "অ্যাপ ইনস্টল করুন", "কম্পিউটারে Windows সফটওয়্যার বা মোবাইলে Android অ্যাপ নামিয়ে নিন। চাইলে ব্রাউজারেও চালাতে পারেন।"],
            ["২", "লগইন করুন", "অ্যাডমিনের দেওয়া ইউজারনেম ও পাসওয়ার্ড দিয়ে লগইন করুন। প্রথমবার চালু করলে অ্যাডমিন অ্যাকাউন্ট তৈরি করতে হয়।"],
            ["৩", "নিশ্চিন্তে কাজ করুন", "নেট না থাকলেও কাজ চলবে; নেট এলে সব ডাটা নিজে থেকেই ক্লাউডে ব্যাকআপ হবে ও অন্য ডিভাইসে চলে যাবে।"],
          ].map(([n, t, d]) => (
            <div key={n} className="flex gap-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-700 text-lg font-bold text-white">{n}</span>
              <div>
                <h3 className="text-lg">{t}</h3>
                <p className="mt-1 text-sm text-muted">{d}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section id="contact" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16">
        <h2 className="text-center text-3xl">যোগাযোগ</h2>
        {contact.length > 0 && (
          <div className="mx-auto mt-8 grid max-w-4xl gap-4 sm:grid-cols-3">
            {contact.map((c) => (
              <div key={c.label} className="card p-5 text-center">
                <p className="text-sm text-muted">{c.label}</p>
                {c.href ? (
                  <a href={c.href} className="mt-1 block break-words font-semibold">
                    {c.value}
                  </a>
                ) : (
                  <p className="mt-1 font-semibold">{c.value}</p>
                )}
              </div>
            ))}
          </div>
        )}
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <Link href="/download" className="btn btn-primary !px-6 !py-2.5 text-base no-underline">
            ডাউনলোড পেজ
          </Link>
          <Link href="/app" className="btn btn-secondary !px-6 !py-2.5 text-base no-underline">
            ওয়েব সংস্করণ
          </Link>
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
