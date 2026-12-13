"use client";

import { useCallback, useEffect, useState } from "react";
import { bnDigits } from "@/lib/bn";

export interface MediaImage {
  full: string;
  thumb: string;
  caption: string;
}

/**
 * A post's cover picture or its gallery; a click opens the pictures full size (arrow keys and Esc work).
 * Without JavaScript the links simply open the picture.
 */
export function PostMedia({ images, title, variant }: { images: MediaImage[]; title: string; variant: "cover" | "gallery" }) {
  const [open, setOpen] = useState<number | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const step = useCallback((d: number) => setOpen((i) => (i === null ? i : (i + d + images.length) % images.length)), [images.length]);

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      else if (e.key === "ArrowRight") step(1);
      else if (e.key === "ArrowLeft") step(-1);
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, close, step]);

  const show = (i: number) => (e: React.MouseEvent) => {
    e.preventDefault();
    setOpen(i);
  };

  const cover = images[0];
  const current = open === null ? null : images[open];

  return (
    <>
      {variant === "cover" && cover && (
        <figure>
          <a href={cover.full} onClick={show(0)} className="block cursor-zoom-in">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={cover.full} alt={cover.caption || title} className="max-h-[560px] w-full rounded border border-line bg-brand-50 object-cover" />
          </a>
          {cover.caption && <figcaption className="mt-1.5 text-center text-sm text-muted">{cover.caption}</figcaption>}
        </figure>
      )}
      {variant === "gallery" && images.length > 1 && (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {images.slice(1).map((img, k) => (
            <li key={img.full}>
              <a href={img.full} onClick={show(k + 1)} className="group block cursor-zoom-in no-underline">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img.thumb} alt={img.caption || `${title} — ছবি ${bnDigits(k + 2)}`} loading="lazy" className="aspect-[4/3] w-full rounded border border-line bg-brand-50 object-cover transition-opacity group-hover:opacity-90" />
                {img.caption && <span className="mt-1 block text-xs leading-snug text-muted">{img.caption}</span>}
              </a>
            </li>
          ))}
        </ul>
      )}
      {current && open !== null && (
        <div role="dialog" aria-modal="true" aria-label={current.caption || title} className="fixed inset-0 z-50 flex flex-col bg-black/90" onClick={(e) => e.target === e.currentTarget && close()}>
          <div className="flex items-center justify-between px-4 py-2 text-sm text-white/80">
            <span>
              {bnDigits(open + 1)} / {bnDigits(images.length)}
            </span>
            <button type="button" onClick={close} className="rounded px-3 py-1 text-2xl leading-none text-white hover:bg-white/10" aria-label="বন্ধ করুন" autoFocus>
              ×
            </button>
          </div>
          <div className="relative flex min-h-0 flex-1 items-center justify-center px-2" onClick={(e) => e.target === e.currentTarget && close()}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={current.full} alt={current.caption || title} className="max-h-full max-w-full object-contain" />
            {images.length > 1 && (
              <>
                <button type="button" onClick={() => step(-1)} className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-black/50 px-3.5 py-2 text-2xl text-white hover:bg-black/70" aria-label="আগের ছবি">
                  ‹
                </button>
                <button type="button" onClick={() => step(1)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-black/50 px-3.5 py-2 text-2xl text-white hover:bg-black/70" aria-label="পরের ছবি">
                  ›
                </button>
              </>
            )}
          </div>
          <p className="min-h-10 px-4 py-3 text-center text-sm text-white/90">{current.caption}</p>
        </div>
      )}
    </>
  );
}
