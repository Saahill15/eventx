"use client";

import { useEffect, useMemo, useState } from "react";
import { LayoutGrid, List, Search, X } from "lucide-react";
import type { FestEvent } from "@/lib/types";
import { dayKey, formatLongDay, inWhen, isUpcoming, localDayKey, type When } from "@/lib/format";
import { AnimatedList } from "./AnimatedList";
import { DateStrip } from "./DateStrip";
import { PosterCard } from "./Poster";
import { TicketRow } from "./TicketRow";
import { Chip } from "./ui/Chip";
import { EmptyState } from "./ui/bits";

type View = "list" | "grid";
export interface ExplorerInitial { q?: string; category?: string; date?: string; free?: boolean; view?: string; when?: string }

export function EventExplorer({ events, initial }: { events: FestEvent[]; initial: ExplorerInitial }) {
  const [q, setQ] = useState(initial.q ?? "");
  const [category, setCategory] = useState<string | null>(initial.category ?? null);
  // "Today" and "Tomorrow" links from the home page arrive as ?when= and become a picked day here
  const [date, setDateRaw] = useState<string | null>(() => initial.date ?? (initial.when === "today" ? localDayKey(0) : initial.when === "tomorrow" ? localDayKey(1) : null));
  const [when, setWhen] = useState<When | null>(initial.when === "weekend" || initial.when === "week" ? initial.when : null);
  const setDate = (d: string | null) => { setDateRaw(d); if (d) setWhen(null); };
  const pickWhen = (w: When) => { setWhen(when === w ? null : w); setDateRaw(null); };
  const [freeOnly, setFreeOnly] = useState(!!initial.free);
  const [view, setView] = useState<View>(initial.view === "list" ? "list" : "grid");

  const upcoming = useMemo(() => events.filter(isUpcoming).sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "").localeCompare(b.time ?? "")), [events]);
  const categories = useMemo(() => Array.from(new Set(upcoming.map((e) => e.category).filter(Boolean) as string[])).sort(), [upcoming]);

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return upcoming.filter((e) => {
      if (category && e.category !== category) return false;
      if (date && dayKey(e.date) !== date) return false;
      if (when && !inWhen(e, when)) return false;
      if (freeOnly && !(e.is_free || !e.price)) return false;
      if (!term) return true;
      return [e.title, e.description ?? "", e.location ?? "", e.fest_name ?? "", e.college_name ?? "", e.category ?? ""].some((t) => t.toLowerCase().includes(term));
    });
  }, [upcoming, q, category, date, when, freeOnly]);

  // Keep the address bar in step with the filters so a filtered view can be shared or reloaded
  useEffect(() => {
    const p = new URLSearchParams();
    if (q.trim()) p.set("q", q.trim());
    if (category) p.set("category", category);
    if (date) p.set("date", date);
    if (when) p.set("when", when);
    if (freeOnly) p.set("free", "1");
    if (view === "list") p.set("view", "list");
    const qs = p.toString();
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  }, [q, category, date, when, freeOnly, view]);

  const active = q.trim() !== "" || category !== null || date !== null || when !== null || freeOnly;
  const clear = () => { setQ(""); setCategory(null); setDateRaw(null); setWhen(null); setFreeOnly(false); };

  return (
    <div>
      <div className="card mb-5 space-y-4 p-4 sm:p-6">
      <div className="flex items-center gap-3">
        <label className="flex h-14 min-w-0 flex-1 items-center gap-3 rounded-full bg-wash px-5 focus-within:ring-4 focus-within:ring-brand/15">
          <Search className="h-5 w-5 text-chip-ink" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search events, venues or fests" aria-label="Search events" className="h-full min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-mute" />
          {q && <button onClick={() => setQ("")} aria-label="Clear search" className="rounded-full p-1 hover:bg-wash"><X className="h-4 w-4" /></button>}
        </label>
        <div className="flex shrink-0 rounded-full bg-chip p-1" role="group" aria-label="View">
          {([["list", List, "List view"], ["grid", LayoutGrid, "Poster view"]] as const).map(([v, Icon, label]) => (
            <button key={v} onClick={() => setView(v)} aria-pressed={view === v} aria-label={label} className={`flex h-10 w-10 items-center justify-center rounded-full transition sm:h-12 sm:w-12 ${view === v ? "bg-white text-chip-ink shadow-[var(--shadow-card)]" : "text-chip-ink/70"}`}><Icon className="h-5 w-5" /></button>
          ))}
        </div>
      </div>

      <DateStrip value={date} onSelect={setDate} days={21} />

      <div className="no-scrollbar flex gap-2 overflow-x-auto" role="group" aria-label="Filters">
        <Chip active={when === "weekend"} onClick={() => pickWhen("weekend")}>This weekend</Chip>
        <Chip active={when === "week"} onClick={() => pickWhen("week")}>This week</Chip>
        <Chip active={freeOnly} onClick={() => setFreeOnly((v) => !v)}>Free</Chip>
        {categories.map((c) => <Chip key={c} active={category === c} onClick={() => setCategory(category === c ? null : c)}>{c}</Chip>)}
      </div>
      </div>

      <p className="mb-5 mt-6 text-sm text-mute" aria-live="polite">
        {shown.length} event{shown.length === 1 ? "" : "s"}{date ? ` on ${formatLongDay(date)}` : when === "weekend" ? " this weekend" : when === "week" ? " this week" : ""}
        {active && <button onClick={clear} className="ml-3 font-semibold text-chip-ink underline underline-offset-4">Clear filters</button>}
      </p>

      {shown.length === 0 ? (
        <EmptyState title={upcoming.length === 0 ? "No upcoming events yet" : "Nothing matches"} body={upcoming.length === 0 ? "New events show up here as fests publish them." : "Try another day or remove a filter."} />
      ) : view === "list" ? (
        <AnimatedList items={shown} getKey={(e) => e.id} render={(e) => <TicketRow event={e} />} className="space-y-3" />
      ) : (
        <AnimatedList items={shown} getKey={(e) => e.id} render={(e) => <PosterCard event={e} />} className="grid grid-cols-2 gap-4 sm:gap-5 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 min-[1900px]:grid-cols-6" />
      )}
    </div>
  );
}
