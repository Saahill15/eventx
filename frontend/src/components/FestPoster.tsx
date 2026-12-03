"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { ArrowUpRight, MapPin } from "lucide-react";
import type { Fest } from "@/lib/types";
import { PosterArt } from "./Poster";

/** A fest card: the banner fills the card and the fest's name, college and line-up sit over it, like a marquee. */
export function FestPoster({ fest, college, size = "md" }: { fest: Fest; college?: string | null; size?: "md" | "lg" }) {
  const what = fest.event_count === 0 && fest.dates_tba ? "Dates coming soon" : `${fest.event_count} event${fest.event_count === 1 ? "" : "s"}`;
  const lg = size === "lg";
  return (
    <motion.div whileHover={{ y: -6 }} transition={{ type: "spring", stiffness: 300, damping: 24 }} className="h-full">
      <Link href={`/fests/${fest.slug}`} className={`group relative block h-full overflow-hidden rounded-[1.25rem] bg-brand-deep shadow-[var(--shadow-card)] transition-shadow hover:shadow-[var(--shadow-pop)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand ${lg ? "min-h-[22rem]" : "aspect-[4/5] sm:aspect-[5/6]"}`}>
        <div className="absolute inset-0 transition duration-700 ease-out group-hover:scale-[1.05]"><PosterArt id={fest.id} title={fest.name} image={fest.banner_url} /></div>
        <div className="absolute inset-0 bg-gradient-to-t from-ink/90 via-ink/25 to-transparent" />
        <span className="absolute right-3 top-3 rounded-full bg-white/95 px-2.5 py-1 text-xs font-semibold text-brand">{what}</span>
        <div className={`absolute inset-x-0 bottom-0 ${lg ? "p-6 sm:p-8" : "p-4"}`}>
          {college && <p className="flex items-center gap-1.5 text-[13px] font-medium text-white/80"><MapPin className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{college}</span></p>}
          <p className={`mt-1 flex items-end justify-between gap-2 font-display font-semibold leading-[1.05] text-white ${lg ? "text-3xl sm:text-5xl" : "text-xl"}`}>
            <span className="line-clamp-2">{fest.name}</span>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-brand transition group-hover:scale-110"><ArrowUpRight className="h-4 w-4" /></span>
          </p>
          {fest.tagline && <p className={`mt-1.5 line-clamp-2 text-white/75 ${lg ? "max-w-md text-base" : "text-[13px]"}`}>{fest.tagline}</p>}
        </div>
      </Link>
    </motion.div>
  );
}
