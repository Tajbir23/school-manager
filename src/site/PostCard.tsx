import Link from "next/link";
import { bnDate } from "@/lib/bn";
import { isUpcoming, postKindLabel } from "@/lib/posts";
import type { PublicPostCard } from "@/server/public";
import { postImageUrl } from "./data";

/** A programme, event or blog post in a list: cover picture, type, date, title and opening lines. */
export function PostCard({ post: p, today }: { post: PublicPostCard; today: string }) {
  const upcoming = isUpcoming(p, today);
  return (
    <article className="card group flex flex-col overflow-hidden transition-shadow hover:shadow-md">
      <Link href={`/posts/${p.id}`} className="block no-underline" tabIndex={-1} aria-hidden>
        {p.cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={postImageUrl(p.cover, "thumb")} alt="" loading="lazy" width={480} height={300} className="aspect-[16/10] w-full bg-brand-50 object-cover" />
        ) : (
          <span className="flex aspect-[16/10] w-full items-center justify-center bg-brand-800 px-6 text-center text-lg font-semibold text-brand-100" style={{ backgroundImage: "radial-gradient(circle at 85% 15%, #0f6b47 0, transparent 55%)" }}>
            {postKindLabel(p.kind)}
          </span>
        )}
      </Link>
      <div className="flex flex-1 flex-col p-4">
        <p className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="badge bg-brand-100 text-brand-800">{postKindLabel(p.kind)}</span>
          {upcoming && <span className="badge bg-accent-500 text-white">আসন্ন</span>}
          <span className="text-muted">{bnDate(p.kind !== "blog" && p.eventDate ? p.eventDate : p.date)}</span>
        </p>
        <h3 className="mt-1.5 line-clamp-2 text-lg leading-snug">
          <Link href={`/posts/${p.id}`} className="text-brand-900 no-underline group-hover:underline">
            {p.title}
          </Link>
        </h3>
        {p.excerpt && <p className="mt-1.5 line-clamp-3 text-sm leading-relaxed text-muted">{p.excerpt}</p>}
        {p.kind !== "blog" && p.place && <p className="mt-auto pt-2 text-xs text-muted">স্থান: {p.place}</p>}
      </div>
    </article>
  );
}
