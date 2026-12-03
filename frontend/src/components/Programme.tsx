import Link from "next/link";
import { ArrowUpRight, MapPin } from "lucide-react";
import type { FestEvent } from "@/lib/types";
import { formatTime, priceLabel, registrationBadge } from "@/lib/format";
import { PosterArt } from "./Poster";

/**
 * One event in a programme, led by its picture: the start time, title, place and what it costs or how to join.
 * `note` marks a multi-day event ("Day 2 of 3").
 */
export function ProgrammeCard({ e, note }: { e: FestEvent; note?: string }) {
  const free = e.is_free || !e.price;
  const badge = e.requires_registration ? (registrationBadge(e) ?? (free ? "Register free" : priceLabel(e))) : priceLabel(e);
  return (
    <Link href={`/events/${e.id}`} className="group flex items-stretch gap-4 rounded-[1.25rem] bg-white p-3 ring-1 ring-line transition hover:shadow-[var(--shadow-pop)] hover:ring-brand/30 sm:gap-6 sm:p-4">
      <span className="relative block w-28 shrink-0 overflow-hidden rounded-xl bg-brand sm:w-48 md:w-56">
        <span className="absolute inset-0 transition duration-500 group-hover:scale-105"><PosterArt id={e.id} title={e.title} image={e.image_url} category={e.category} /></span>
        <span className="absolute inset-0 bg-gradient-to-t from-ink/60 to-transparent sm:hidden" />
        {e.time && <span className="absolute bottom-2 left-2 rounded-full bg-white px-2 py-0.5 text-xs font-bold text-brand sm:hidden">{formatTime(e.time)}</span>}
      </span>
      <span className="hidden w-24 shrink-0 flex-col justify-center border-r border-line pr-6 sm:flex">
        <span className="font-display text-2xl font-semibold leading-none text-ink">{e.time ? formatTime(e.time).replace(/\s?(am|pm)$/i, "") : "TBA"}</span>
        <span className="mt-1 text-xs font-semibold uppercase tracking-wide text-mute">{e.time ? (formatTime(e.time).match(/(am|pm)$/i)?.[0] ?? "") : "Time"}</span>
      </span>
      <span className="flex min-w-0 flex-1 flex-col justify-center py-1">
        {e.category && <span className="text-xs font-semibold uppercase tracking-wide text-brand">{e.category}</span>}
        <span className="mt-0.5 block font-display text-lg font-semibold leading-snug text-ink group-hover:text-brand sm:text-2xl">{e.title}</span>
        {note && <span className="mt-0.5 block text-sm font-semibold text-brand">{note}</span>}
        {e.description && <span className="mt-1 line-clamp-2 hidden max-w-2xl text-mute sm:block">{e.description}</span>}
        <span className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          {e.location && <span className="flex min-w-0 items-center gap-1.5 text-mute"><MapPin className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{e.location}</span></span>}
          <span className={`font-semibold ${free ? "text-emerald-700" : "text-ink"}`}>{badge}</span>
        </span>
      </span>
      <span className="hidden h-10 w-10 shrink-0 items-center justify-center self-center rounded-full text-brand ring-1 ring-line transition group-hover:bg-brand group-hover:text-white group-hover:ring-brand md:flex"><ArrowUpRight className="h-4 w-4" /></span>
    </Link>
  );
}
