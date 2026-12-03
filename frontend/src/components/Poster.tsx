"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Clock, MapPin } from "lucide-react";
import { mediaSrc } from "@/lib/api";
import type { FestEvent } from "@/lib/types";
import { formatDayNumber, formatMonthShort, formatTime, priceLabel } from "@/lib/format";
import { stockPhoto } from "@/lib/stock";

// Light indigo tints, still used for small accents such as the fest timeline
const TINTS = [
  { bg: "#e3e7f5", line: "#b9c2e6", ink: "#26356f" },
  { bg: "#d9def2", line: "#aab5e0", ink: "#1b2754" },
  { bg: "#eceef5", line: "#c3c9e3", ink: "#26356f" },
  { bg: "#dde2f4", line: "#b0bae2", ink: "#26356f" },
  { bg: "#e7e9f3", line: "#bdc4df", ink: "#1b2754" },
];
export const tintFor = (id: number) => TINTS[id % TINTS.length];

/** A plain image that swaps to a fallback when it fails, even if it failed before the page hydrated */
export function SafeImg({ src, fallback, className = "", eager = false }: { src: string | null | undefined; fallback: string; className?: string; eager?: boolean }) {
  const [bad, setBad] = useState(false);
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => { const el = ref.current; if (el && el.complete && el.naturalWidth === 0) setBad(true); }, [src]);
  // eslint-disable-next-line @next/next/no-img-element
  return <img ref={ref} src={!src || bad ? fallback : (mediaSrc(src) ?? src)} alt="" aria-hidden referrerPolicy="no-referrer" loading={eager ? "eager" : "lazy"} onError={() => setBad(true)} className={className} />;
}

/**
 * A listing's picture. Organisers' own artwork shows as it is. Without it (or when it fails to load) a photo for the
 * category stands in, washed in indigo, so a placeholder never passes for the fest's own poster but still looks good.
 */
export function PosterArt({ id, title, image, category, className = "", eager = false }: { id?: number; title: string; image?: string | null; category?: string | null; kicker?: string | null; showTitle?: boolean; className?: string; eager?: boolean }) {
  const [broken, setBroken] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  // An image can fail before the page hydrates, when onError is not attached yet
  useEffect(() => { const el = img.current; if (el && el.complete && el.naturalWidth === 0) setBroken(true); }, [image]);
  if (image && !broken) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img ref={img} src={mediaSrc(image) ?? image} alt={title} loading={eager ? "eager" : "lazy"} referrerPolicy="no-referrer" onError={() => setBroken(true)} className={`h-full w-full object-cover ${className}`} />;
  }
  return (
    <span className={`relative block h-full w-full overflow-hidden bg-brand ${className}`} role="img" aria-label={title}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={stockPhoto(category, 800, id)} alt="" loading={eager ? "eager" : "lazy"} referrerPolicy="no-referrer" className="h-full w-full object-cover grayscale brightness-110 contrast-110" />
      <span className="absolute inset-0 bg-[#4357b8] mix-blend-color" />
      <span className="absolute inset-0 bg-[#26356f]/15" />
    </span>
  );
}

/**
 * The HiveOut event card: a tall picture with the date pinned on it, and the title, place and time set below so
 * they read at a glance.
 */
export function PosterCard({ event, className = "" }: { event: FestEvent; className?: string; notch?: string }) {
  const free = event.is_free || !event.price;
  return (
    <motion.div whileHover={{ y: -6 }} transition={{ type: "spring", stiffness: 300, damping: 24 }} className={className}>
      <Link href={`/events/${event.id}`} className="group block rounded-[1.25rem] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand">
        <div className="relative aspect-[4/5] overflow-hidden rounded-[1.25rem] bg-wash shadow-[var(--shadow-card)] transition-shadow duration-300 group-hover:shadow-[var(--shadow-pop)]">
          <div className="h-full w-full transition duration-700 ease-out group-hover:scale-[1.05]">
            <PosterArt id={event.id} title={event.title} image={event.image_url} category={event.category} />
          </div>
          <span className="absolute left-3 top-3 flex w-12 flex-col items-center rounded-xl bg-white py-1.5 text-ink shadow-sm">
            <span className="tabular font-display text-xl font-semibold leading-none">{formatDayNumber(event.date)}</span>
            <span className="mt-0.5 text-[10px] font-bold tracking-wider text-brand">{formatMonthShort(event.date)}</span>
          </span>
          {event.cancelled
            ? <span className="absolute right-3 top-3 rounded-full bg-red-600 px-2.5 py-1 text-xs font-semibold text-white">Cancelled</span>
            : <span className={`absolute right-3 top-3 rounded-full px-2.5 py-1 text-xs font-semibold shadow-sm ${free ? "bg-emerald-500 text-white" : "bg-white text-ink"}`}>{priceLabel(event)}</span>}
          <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 bg-gradient-to-t from-ink/80 via-ink/30 to-transparent p-3 pt-10">
            <span className="truncate text-xs font-semibold text-white/90">{event.fest_name ?? event.category ?? "Open event"}</span>
            <span className="flex h-8 w-8 shrink-0 translate-y-1 items-center justify-center rounded-full bg-white text-brand opacity-0 transition duration-300 group-hover:translate-y-0 group-hover:opacity-100"><ArrowUpRight className="h-4 w-4" /></span>
          </span>
        </div>
        <div className="px-1 pt-3">
          <p className="line-clamp-2 font-display text-[1.08rem] font-semibold leading-snug text-ink transition group-hover:text-brand">{event.title}</p>
          <p className="mt-1 flex items-center gap-1 text-[13px] text-mute"><MapPin className="h-3.5 w-3.5 shrink-0 text-brand" /><span className="truncate">{event.location ?? "Venue to be announced"}</span></p>
          {event.time && <p className="mt-0.5 flex items-center gap-1 text-[13px] text-mute"><Clock className="h-3.5 w-3.5 shrink-0 text-brand" />{formatTime(event.time)}</p>}
        </div>
      </Link>
    </motion.div>
  );
}
