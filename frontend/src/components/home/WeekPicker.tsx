"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import { ArrowRight, ArrowUpRight, Clock, MapPin } from "lucide-react";
import type { FestEvent } from "@/lib/types";
import { dayKey, formatTime, priceLabel } from "@/lib/format";
import { PosterArt } from "../Poster";

const dayParts = (k: string) => {
  const d = new Date(`${k}T00:00:00`);
  return { wd: d.toLocaleDateString("en-IN", { weekday: "short" }), n: d.getDate(), mon: d.toLocaleDateString("en-IN", { month: "short" }) };
};

/**
 * The coming days as a line-up: pick a day and its headline event fills the left, with everything else that day
 * listed beside it. Days come from the events themselves, so a tab is never empty.
 */
export function WeekPicker({ events }: { events: FestEvent[] }) {
  const days = useMemo(() => Array.from(new Set(events.map((e) => dayKey(e.date)))).slice(0, 7), [events]);
  const [day, setDay] = useState<string | "all">("all");
  const list = useMemo(() => (day === "all" ? events : events.filter((e) => dayKey(e.date) === day)), [events, day]);
  const [lead, ...rest] = list;
  const rows = rest.slice(0, 5);
  const more = list.length - 1 - rows.length;

  if (!lead) return null;
  const free = lead.is_free || !lead.price;

  return (
    <div>
      <div role="tablist" aria-label="Pick a day" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
        <DayTab on={day === "all"} onClick={() => setDay("all")} top="All" big="Week" sub={`${events.length} ${events.length === 1 ? "event" : "events"}`} />
        {days.map((k) => {
          const p = dayParts(k);
          const n = events.filter((e) => dayKey(e.date) === k).length;
          return <DayTab key={k} on={day === k} onClick={() => setDay(k)} top={p.wd} big={String(p.n)} sub={`${p.mon} · ${n}`} />;
        })}
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={day} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-8">
          {/* The headline event */}
          <Link href={`/events/${lead.id}`} className="group relative block min-h-[26rem] min-w-0 overflow-hidden rounded-[1.5rem] bg-brand shadow-[var(--shadow-card)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand lg:min-h-[32rem]">
            <div className="absolute inset-0 transition duration-700 group-hover:scale-[1.04]"><PosterArt id={lead.id} title={lead.title} image={lead.image_url} category={lead.category} /></div>
            <div className="absolute inset-0 bg-gradient-to-t from-ink/95 via-ink/40 to-transparent" />
            <div className="absolute left-5 top-5 flex gap-2">
              <span className="rounded-full bg-white px-3 py-1 text-xs font-bold uppercase tracking-wide text-brand">{day === "all" ? "Up next" : "Headliner"}</span>
              <span className={`rounded-full px-3 py-1 text-xs font-semibold ${free ? "bg-emerald-500 text-white" : "bg-white/90 text-ink"}`}>{priceLabel(lead)}</span>
            </div>
            <div className="absolute inset-x-0 bottom-0 p-6 text-white sm:p-8">
              <p className="text-sm font-medium text-white/75">{[lead.category, lead.fest_name].filter(Boolean).join(" · ") || "Event"}</p>
              <h3 className="mt-2 text-balance font-display text-3xl font-semibold leading-[1.02] sm:text-[2.6rem]">{lead.title}</h3>
              <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[15px] text-white/85">
                <span className="flex items-center gap-1.5"><Clock className="h-4 w-4" />{new Date(lead.date).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}{lead.time ? `, ${formatTime(lead.time)}` : ""}</span>
                <span className="flex items-center gap-1.5"><MapPin className="h-4 w-4" />{lead.location ?? "Venue to be announced"}</span>
              </p>
              <span className="mt-5 inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-semibold text-brand transition group-hover:bg-tint">See the event <ArrowRight className="h-4 w-4" /></span>
            </div>
          </Link>

          {/* The rest of the line-up */}
          <div className="flex min-w-0 flex-col">
            {rows.length === 0 ? (
              <div className="flex flex-1 items-center justify-center rounded-[1.5rem] bg-white p-10 text-center text-mute ring-1 ring-line">That is the only event on this day so far. More land here as fests publish them.</div>
            ) : (
              <ol className="flex-1 divide-y divide-line overflow-hidden rounded-[1.5rem] bg-white ring-1 ring-line">
                {rows.map((e) => {
                  const p = dayParts(dayKey(e.date));
                  return (
                    <li key={e.id}>
                      <Link href={`/events/${e.id}`} className="group flex items-center gap-4 p-3 pr-4 transition hover:bg-tint/50 sm:gap-5">
                        <span className="relative block h-20 w-28 shrink-0 overflow-hidden rounded-xl sm:h-[5.5rem] sm:w-36"><span className="block h-full w-full transition duration-500 group-hover:scale-105"><PosterArt id={e.id} title={e.title} image={e.image_url} category={e.category} /></span></span>
                        <span className="hidden w-12 shrink-0 flex-col items-center sm:flex">
                          <span className="text-[11px] font-semibold uppercase text-mute">{p.wd}</span>
                          <span className="font-display text-2xl font-semibold leading-none text-ink">{p.n}</span>
                          <span className="text-[11px] font-semibold uppercase text-brand">{p.mon}</span>
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-display text-lg font-semibold text-ink group-hover:text-brand">{e.title}</span>
                          <span className="block truncate text-sm text-mute">{[e.time ? formatTime(e.time) : null, e.location, e.fest_name].filter(Boolean).join(" · ")}</span>
                          <span className={`mt-1 block text-sm font-semibold ${e.is_free || !e.price ? "text-emerald-700" : "text-ink"}`}>{priceLabel(e)}</span>
                        </span>
                        <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full text-brand ring-1 ring-line transition group-hover:bg-brand group-hover:text-white group-hover:ring-brand sm:flex"><ArrowUpRight className="h-4 w-4" /></span>
                      </Link>
                    </li>
                  );
                })}
              </ol>
            )}
            <Link href={day === "all" ? "/events" : `/events?date=${day}`} className="mt-4 inline-flex items-center gap-1.5 self-start font-semibold text-brand hover:underline">
              {more > 0 ? `${more} more ${day === "all" ? "coming up" : "that day"}` : "Browse all events"} <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function DayTab({ on, onClick, top, big, sub }: { on: boolean; onClick: () => void; top: string; big: string; sub: string }) {
  return (
    <button role="tab" aria-selected={on} onClick={onClick}
      className={`flex w-[5.5rem] shrink-0 flex-col items-center rounded-2xl px-3 py-2.5 transition ${on ? "bg-brand text-white shadow-[var(--shadow-glow)]" : "bg-white text-ink ring-1 ring-line hover:bg-tint"}`}>
      <span className={`text-xs font-semibold uppercase ${on ? "text-white/80" : "text-mute"}`}>{top}</span>
      <span className="font-display text-2xl font-semibold leading-tight">{big}</span>
      <span className={`text-[11px] font-medium ${on ? "text-white/75" : "text-mute"}`}>{sub}</span>
    </button>
  );
}
