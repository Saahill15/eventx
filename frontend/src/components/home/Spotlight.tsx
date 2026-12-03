"use client";

import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, CalendarDays, MapPin, Pause, Play, Ticket } from "lucide-react";
import { mediaSrc } from "@/lib/api";
import { stockPhoto } from "@/lib/stock";
import { SafeImg } from "../Poster";

export interface SpotlightItem {
  key: string;
  href: string;
  image: string | null;
  /** An MP4/WebM file or a YouTube link, played muted behind the text */
  video?: string | null;
  kicker: string;
  title: string;
  blurb?: string | null;
  when?: string | null;
  where?: string | null;
  count?: string | null;
  cta: string;
}

const EVERY = 8000;

const youTubeId = (url: string) => url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{11})/)?.[1] ?? null;

/** The moving picture behind a slide: a muted looping video when there is one, otherwise the artwork drifting slowly. */
function Backdrop({ item, active, reduce, playing }: { item: SpotlightItem; active: boolean; reduce: boolean | null; playing: boolean }) {
  const vid = useRef<HTMLVideoElement>(null);
  const [bad, setBad] = useState(false);
  const yt = item.video ? youTubeId(item.video) : null;
  const still = mediaSrc(item.image) ?? item.image ?? stockPhoto("Fest", 1800);

  useEffect(() => {
    const v = vid.current;
    if (!v) return;
    if (active && playing && !reduce) v.play().catch(() => {}); else v.pause();
  }, [active, playing, reduce]);

  return (
    <div className={`absolute inset-0 transition-opacity duration-1000 ${active ? "opacity-100" : "opacity-0"}`} aria-hidden>
      <SafeImg src={item.image} fallback={stockPhoto("Fest", 1800)} eager={active}
        className={`absolute inset-0 h-full w-full object-cover ${active && !reduce ? "animate-[spot-drift_14s_ease-out_forwards]" : ""}`} />
      {item.video && !yt && !bad && !reduce && (
        <video ref={vid} src={item.video} poster={still} muted loop playsInline preload={active ? "auto" : "none"} onError={() => setBad(true)} className="absolute inset-0 h-full w-full object-cover" />
      )}
      {yt && active && !reduce && playing && (
        <iframe title="" tabIndex={-1} src={`https://www.youtube-nocookie.com/embed/${yt}?autoplay=1&mute=1&loop=1&playlist=${yt}&controls=0&modestbranding=1&playsinline=1&rel=0`} allow="autoplay; encrypted-media"
          className="pointer-events-none absolute left-1/2 top-1/2 h-[56.25vw] min-h-full w-[177.78vh] min-w-full -translate-x-1/2 -translate-y-1/2 border-0" />
      )}
    </div>
  );
}

/**
 * The home page spotlight: a full-width moving picture of the fests worth knowing about, one at a time, with what
 * it is, when, where and the way in. Advances on its own; the visitor can pause it or pick from the queue.
 */
export function Spotlight({ items }: { items: SpotlightItem[] }) {
  const reduce = useReducedMotion();
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [hover, setHover] = useState(false);
  const count = items.length;
  const go = useCallback((n: number) => setAt(((n % count) + count) % count), [count]);

  useEffect(() => {
    if (reduce || !playing || hover || count < 2) return;
    const t = window.setTimeout(() => go(at + 1), EVERY);
    return () => window.clearTimeout(t);
  }, [at, playing, hover, reduce, count, go]);

  if (count === 0) return null;
  const s = items[at];

  return (
    <section aria-roledescription="carousel" aria-label="Spotlight" className="relative -mt-16 h-[86svh] min-h-[560px] max-h-[880px] overflow-hidden bg-ink text-white"
      onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      {items.map((it, i) => <Backdrop key={it.key} item={it} active={i === at} reduce={reduce} playing={playing} />)}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-ink/85 via-ink/45 to-ink/5" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink via-ink/20 to-transparent" />

      <div className="relative mx-auto flex h-full max-w-[1240px] flex-col justify-end px-4 pb-24 sm:px-6 sm:pb-28">
        <AnimatePresence mode="wait">
          <motion.div key={s.key} initial={reduce ? false : { opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? undefined : { opacity: 0, y: -12 }} transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }} className="max-w-3xl">
            <p className="inline-flex items-center gap-2 rounded-full bg-white/12 px-3 py-1.5 text-[13px] font-semibold text-white ring-1 ring-white/20 backdrop-blur-md">
              <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white/70 motion-reduce:hidden" /><span className="relative inline-flex h-2 w-2 rounded-full bg-white" /></span>
              {s.kicker}
            </p>
            <h1 className="mt-4 text-balance font-display text-[2.9rem] font-semibold leading-[0.95] tracking-[-0.01em] sm:text-7xl lg:text-[6.25rem]">{s.title}</h1>
            {s.blurb && <p className="mt-4 max-w-xl text-lg leading-relaxed text-white/80 sm:text-xl">{s.blurb}</p>}
            <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-[15px] font-medium text-white/90">
              {s.when && <li className="flex items-center gap-2"><CalendarDays className="h-4 w-4 text-brand-soft" />{s.when}</li>}
              {s.where && <li className="flex items-center gap-2"><MapPin className="h-4 w-4 text-brand-soft" />{s.where}</li>}
              {s.count && <li className="flex items-center gap-2"><Ticket className="h-4 w-4 text-brand-soft" />{s.count}</li>}
            </ul>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href={s.href} className="inline-flex h-13 items-center gap-2 rounded-full bg-white px-7 py-3.5 text-base font-semibold text-brand shadow-[0_12px_40px_-12px_rgba(0,0,0,0.5)] transition hover:bg-tint active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
                {s.cta} <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/fests" className="inline-flex items-center gap-2 rounded-full px-6 py-3.5 text-base font-semibold text-white ring-1 ring-white/35 backdrop-blur-sm transition hover:bg-white/12">All fests</Link>
            </div>
          </motion.div>
        </AnimatePresence>

        {/* The queue: what comes up next in the spotlight */}
        {count > 1 && (
          <div className="absolute bottom-24 right-6 hidden w-[19rem] flex-col gap-2 lg:flex" role="tablist" aria-label="Choose a fest">
            {items.map((it, i) => (
              <button key={it.key} role="tab" aria-selected={i === at} onClick={() => go(i)}
                className={`group relative flex items-center gap-3 overflow-hidden rounded-2xl p-2 pr-3 text-left ring-1 backdrop-blur-md transition ${i === at ? "bg-white/18 ring-white/40" : "bg-ink/30 ring-white/10 hover:bg-white/10"}`}>
                <SafeImg src={it.image} fallback={stockPhoto("Fest", 200)} className="h-12 w-16 shrink-0 rounded-lg object-cover" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{it.title}</span>
                  <span className="block truncate text-xs text-white/65">{it.when ?? it.kicker}</span>
                </span>
                {i === at && <span key={`${it.key}-${playing}-${hover}`} className={`absolute bottom-0 left-0 h-[3px] bg-white ${playing && !hover && !reduce ? "animate-[slide-progress_8s_linear_forwards]" : "w-full opacity-40"}`} />}
              </button>
            ))}
          </div>
        )}

        <div className="absolute right-4 top-20 flex items-center gap-2 sm:right-6 lg:top-24">
          {count > 1 && <div className="flex gap-1.5 lg:hidden">{items.map((it, i) => <button key={it.key} onClick={() => go(i)} aria-label={it.title} className={`h-1.5 rounded-full transition-all ${i === at ? "w-6 bg-white" : "w-1.5 bg-white/50"}`} />)}</div>}
          {!reduce && <button onClick={() => setPlaying((p) => !p)} aria-label={playing ? "Pause the spotlight" : "Play the spotlight"} className="flex h-9 w-9 items-center justify-center rounded-full bg-ink/40 text-white ring-1 ring-white/25 backdrop-blur-md transition hover:bg-white/20">{playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}</button>}
        </div>
      </div>
    </section>
  );
}

/** The same moving picture on its own, for the top of a fest page */
export function HeroMedia({ image, video }: { image: string | null; video?: string | null }) {
  const reduce = useReducedMotion();
  return <Backdrop item={{ key: "hero", href: "", image, video, kicker: "", title: "", cta: "" }} active reduce={reduce} playing />;
}
