"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import type { FestEvent } from "@/lib/types";
import { formatDay, formatTime } from "@/lib/format";
import { CORE_CATEGORIES, stockPhoto } from "@/lib/stock";
import { PosterArt } from "../Poster";

/**
 * A full-width dark band: the vibes as a big list on the left; choosing one swaps the photo behind the band and
 * shows that vibe's next events on the right.
 */
export function VibeExplorer({ events }: { events: FestEvent[] }) {
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const e of events) if (e.category) c[e.category] = (c[e.category] ?? 0) + 1;
    return c;
  }, [events]);
  const vibes = useMemo(() => Array.from(new Set([...Object.keys(counts), ...CORE_CATEGORIES]))
    .sort((a, b) => (counts[b] ?? 0) - (counts[a] ?? 0) || CORE_CATEGORIES.indexOf(a) - CORE_CATEGORIES.indexOf(b)).slice(0, 8), [counts]);
  const [vibe, setVibe] = useState(vibes[0]);
  const picks = events.filter((e) => e.category === vibe).slice(0, 3);

  return (
    <section aria-labelledby="vibe-h" className="relative mt-20 overflow-hidden bg-ink text-white sm:mt-28">
      {/* Every photo stays mounted so switching is instant */}
      {vibes.map((v) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={v} src={stockPhoto(v, 1800)} alt="" aria-hidden loading="lazy" referrerPolicy="no-referrer"
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ${v === vibe ? "opacity-45" : "opacity-0"}`} />
      ))}
      <div className="absolute inset-0 bg-gradient-to-r from-ink via-ink/80 to-ink/40" />

      <div className="relative mx-auto grid max-w-[1240px] gap-10 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-brand-soft">Explore by vibe</p>
          <h2 id="vibe-h" className="mt-2 font-display text-4xl font-semibold leading-[1.02] sm:text-5xl">What are you in the mood for?</h2>
          <ul role="tablist" aria-label="Vibes" className="no-scrollbar -mx-4 mt-8 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:block lg:space-y-1 lg:overflow-visible lg:px-0">
            {vibes.map((v) => (
              <li key={v} className="shrink-0">
                <button role="tab" aria-selected={v === vibe} onClick={() => setVibe(v)} onMouseEnter={() => setVibe(v)}
                  className={`group flex items-baseline gap-3 rounded-full px-4 py-2 text-left transition lg:w-full lg:rounded-none lg:px-0 lg:py-1.5 ${v === vibe ? "bg-white text-brand lg:bg-transparent lg:text-white" : "bg-white/10 text-white/80 lg:bg-transparent lg:text-white/40 lg:hover:text-white/80"}`}>
                  <span className="font-display text-base font-semibold lg:text-[2.6rem] lg:leading-[1.1]">{v}</span>
                  <span className={`text-xs font-semibold tabular-nums lg:text-sm ${v === vibe ? "lg:text-brand-soft" : ""}`}>{counts[v] ?? 0}</span>
                  {v === vibe && <ArrowRight className="hidden h-6 w-6 self-center text-brand-soft lg:block" />}
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex min-w-0 flex-col justify-end">
          <AnimatePresence mode="wait">
            <motion.div key={vibe} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }} transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}>
              {picks.length === 0 ? (
                <div className="rounded-[1.5rem] bg-white/8 p-8 ring-1 ring-white/15 backdrop-blur-md">
                  <p className="font-display text-2xl font-semibold">No {vibe.toLowerCase()} events just yet</p>
                  <p className="mt-2 max-w-md text-white/70">They show up here the moment a fest publishes one. Meanwhile, see everything that is on.</p>
                  <Link href="/events" className="mt-6 inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-semibold text-brand">All events <ArrowRight className="h-4 w-4" /></Link>
                </div>
              ) : (
                <>
                  <div className="grid gap-3 sm:grid-cols-3 sm:gap-4">
                    {picks.map((e) => (
                      <Link key={e.id} href={`/events/${e.id}`} className="group flex overflow-hidden rounded-[1.25rem] bg-white/8 ring-1 ring-white/15 backdrop-blur-md transition hover:bg-white/14 sm:block">
                        <span className="block aspect-square w-28 shrink-0 overflow-hidden sm:aspect-[4/3] sm:w-auto"><span className="block h-full w-full transition duration-500 group-hover:scale-105"><PosterArt id={e.id} title={e.title} image={e.image_url} category={e.category} /></span></span>
                        <span className="block min-w-0 flex-1 p-4">
                          <span className="block text-xs font-semibold text-brand-soft">{formatDay(e.date)}{e.time ? ` · ${formatTime(e.time)}` : ""}</span>
                          <span className="mt-1 flex items-start justify-between gap-2 font-display text-lg font-semibold leading-snug"><span className="line-clamp-2">{e.title}</span><ArrowUpRight className="mt-1 h-4 w-4 shrink-0 text-white/60 transition group-hover:text-white" /></span>
                          <span className="mt-1 block truncate text-sm text-white/65">{e.location ?? e.fest_name ?? "Venue to be announced"}</span>
                        </span>
                      </Link>
                    ))}
                  </div>
                  <Link href={`/events?category=${encodeURIComponent(vibe)}`} className="mt-6 inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-semibold text-brand transition hover:bg-tint">All {vibe.toLowerCase()} events <ArrowRight className="h-4 w-4" /></Link>
                </>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}
