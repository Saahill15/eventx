"use client";

import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, CornerDownLeft, Search, Tent, X } from "lucide-react";
import { api } from "@/lib/api";
import type { Fest, FestEvent } from "@/lib/types";
import { formatDay } from "@/lib/format";

interface Hit { key: string; href: string; title: string; sub: string; kind: "fest" | "event" }

// Fests and events are fetched once per page load and shared by every search box
let cache: Promise<[Fest[], FestEvent[]]> | null = null;
const loadAll = () => (cache ??= Promise.all([api<Fest[]>("/api/fests/").catch(() => []), api<FestEvent[]>("/api/events/").catch(() => [])]));

/**
 * A search field that shows matching fests and events right under itself, in place. Enter opens the highlighted
 * match, or searches all events when nothing matches. Used in the top bar and on the home page.
 */
export function InlineSearch({ autoFocus = false, onClose, size = "md", placeholder = "Search fests, events or venues", menuClass = "inset-x-0", inputId }: { inputId?: string; autoFocus?: boolean; onClose?: () => void; size?: "md" | "lg"; placeholder?: string; menuClass?: string }) {
  const router = useRouter();
  const wrap = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [fests, setFests] = useState<Fest[]>([]);
  const [events, setEvents] = useState<FestEvent[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [active, setActive] = useState(0);

  const load = () => { if (!loaded) loadAll().then(([f, e]) => { setFests(f); setEvents(e); setLoaded(true); }); };
  useEffect(() => { if (autoFocus) { input.current?.focus(); load(); setOpen(true); } }, [autoFocus]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const away = (e: MouseEvent) => { if (wrap.current && !wrap.current.contains(e.target as Node)) { setOpen(false); onClose?.(); } };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [onClose]);

  const hits = useMemo<Hit[]>(() => {
    const term = q.trim().toLowerCase();
    const festHits: Hit[] = fests.filter((f) => !term || `${f.name} ${f.tagline ?? ""}`.toLowerCase().includes(term)).map((f) => ({ key: `f${f.id}`, href: `/fests/${f.slug}`, title: f.name, sub: f.tagline ?? "College fest", kind: "fest" }));
    const eventHits: Hit[] = events.filter((e) => !term || `${e.title} ${e.location ?? ""} ${e.fest_name ?? ""} ${e.category ?? ""}`.toLowerCase().includes(term)).map((e) => ({ key: `e${e.id}`, href: `/events/${e.id}`, title: e.title, sub: `${formatDay(e.date)}${e.fest_name ? ` · ${e.fest_name}` : ""}`, kind: "event" }));
    return [...festHits, ...eventHits].slice(0, 8);
  }, [q, fests, events]);

  useEffect(() => { setActive(0); }, [q]);

  const close = () => { setOpen(false); onClose?.(); };
  const go = (href: string) => { close(); setQ(""); router.push(href); };
  const submit = () => (hits[active] && q.trim() ? go(hits[active].href) : go(q.trim() ? `/events?q=${encodeURIComponent(q.trim())}` : "/events"));

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((i) => Math.min(i + 1, hits.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
    else if (e.key === "Enter") { e.preventDefault(); submit(); }
    else if (e.key === "Escape") { input.current?.blur(); close(); }
  };

  const lg = size === "lg";
  return (
    <div ref={wrap} className="relative w-full">
      <div className={`flex w-full items-center gap-3 rounded-full bg-white ring-1 transition focus-within:ring-2 focus-within:ring-brand/40 ${lg ? "h-14 pl-5 pr-2 shadow-[var(--shadow-card)] ring-line" : "h-10 pl-4 pr-1.5 ring-line"}`}>
        <Search className={`shrink-0 text-brand ${lg ? "h-5 w-5" : "h-4 w-4"}`} />
        <input ref={input} id={inputId} value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => { load(); setOpen(true); }} onKeyDown={onKey} placeholder={placeholder} aria-label="Search fests and events" role="combobox" aria-expanded={open} aria-controls="search-hits" aria-autocomplete="list"
          className={`min-w-0 flex-1 bg-transparent outline-none placeholder:text-mute ${lg ? "text-base" : "text-sm"}`} />
        {lg ? <button type="button" onClick={submit} className="flex h-10 shrink-0 items-center rounded-full bg-brand px-5 text-sm font-semibold text-white transition hover:bg-brand-lift">Search</button>
          : onClose && <button type="button" onClick={close} aria-label="Close search" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-mute transition hover:bg-wash hover:text-ink"><X className="h-4 w-4" /></button>}
      </div>
      <AnimatePresence>
        {open && (
          <motion.ul id="search-hits" role="listbox" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.15 }}
            className={`absolute ${menuClass} top-[calc(100%+8px)] z-[70] max-h-[60vh] overflow-y-auto rounded-2xl bg-white p-1.5 text-left shadow-[var(--shadow-pop)] ring-1 ring-line`}>
            {hits.length === 0 && <li className="px-4 py-6 text-center text-sm text-mute">{loaded ? "Nothing found. Press Enter to search all events." : "Loading…"}</li>}
            {hits.map((h, i) => (
              <li key={h.key} role="option" aria-selected={i === active}>
                <button type="button" onMouseEnter={() => setActive(i)} onClick={() => go(h.href)} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${i === active ? "bg-tint" : ""}`}>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-wash text-brand">{h.kind === "fest" ? <Tent className="h-4 w-4" /> : <CalendarDays className="h-4 w-4" />}</span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-ink">{h.title}</span><span className="block truncate text-xs text-mute">{h.sub}</span></span>
                  {i === active && <CornerDownLeft className="h-4 w-4 text-mute" />}
                </button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
