"use client";

import Link from "next/link";
import { Bell, CheckCheck, Settings2, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/auth";
import { loadInbox, onInboxChange, readAll, unreadCount, byDay, type InboxFilter, type InboxItem } from "@/lib/inbox";
import { Skeleton } from "@/components/ui/bits";
import { NotificationRow } from "@/components/notifications/NotificationRow";

const TABS: { id: InboxFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "unread", label: "Unread" },
  { id: "invites", label: "Invitations" },
];

/**
 * The bell next to the profile button. It shows how many things are unread and opens a panel with the latest ones,
 * grouped by day, with the full list and email settings one click away on /notifications.
 * `light` draws it white, for the see-through bar over the home spotlight.
 */
export function NotificationBell({ light = false }: { light?: boolean }) {
  const { user } = useAuth();
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);

  const refreshCount = useCallback(() => {
    unreadCount().then((r) => setUnread(r.count)).catch(() => {});
  }, []);

  useEffect(() => {
    if (!user) return;
    refreshCount();
    const timer = setInterval(refreshCount, 60_000);
    const onFocus = () => refreshCount();
    window.addEventListener("focus", onFocus);
    const stop = onInboxChange(refreshCount);
    return () => { clearInterval(timer); window.removeEventListener("focus", onFocus); stop(); };
  }, [user, refreshCount]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    const onClick = (e: MouseEvent) => { if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false); };
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => { window.removeEventListener("keydown", onKey); document.removeEventListener("mousedown", onClick); };
  }, [open]);

  if (!user) return null;
  const label = unread > 0 ? `Notifications, ${unread} unread` : "Notifications";
  return (
    <div className="relative" ref={wrap}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={`relative flex h-10 w-10 items-center justify-center rounded-full ring-1 transition active:scale-95 ${open ? "bg-tint text-brand ring-transparent" : light ? "text-white ring-white/30 hover:bg-white/15" : "text-ink ring-line hover:bg-tint hover:text-brand hover:ring-transparent"}`}
      >
        <Bell className="h-[18px] w-[18px]" />
        {unread > 0 && <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1 text-[11px] font-bold text-white ring-2 ring-white">{unread > 99 ? "99+" : unread}</span>}
      </button>
      {open && <Panel unread={unread} onClose={() => setOpen(false)} />}
    </div>
  );
}

function Panel({ unread, onClose }: { unread: number; onClose: () => void }) {
  const [tab, setTab] = useState<InboxFilter>("all");
  const [items, setItems] = useState<InboxItem[] | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    loadInbox(tab, undefined, 20)
      .then((page) => { setItems(page.items); setError(""); })
      .catch((e) => { setError(e instanceof Error ? e.message : "Could not load your notifications."); setItems([]); });
  }, [tab]);

  useEffect(() => { setItems(null); load(); }, [load]);

  const change = (id: string, next: InboxItem | null) =>
    setItems((list) => list && (next ? list.map((i) => (i.id === id ? next : i)) : list.filter((i) => i.id !== id)));

  const markAll = () => readAll().then(() => setItems((list) => list && (tab === "unread" ? [] : list.map((i) => ({ ...i, read: true }))))).catch(() => {});

  return (
    <div
      role="dialog"
      aria-label="Notifications"
      className="fixed inset-x-3 top-[4.25rem] z-[60] flex max-h-[calc(100dvh-5.5rem)] flex-col overflow-hidden rounded-3xl bg-white text-ink shadow-[var(--shadow-pop)] ring-1 ring-line sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-[26rem] sm:max-h-[min(36rem,calc(100dvh-6rem))]"
    >
      <div className="flex items-center justify-between gap-2 px-5 pb-2 pt-4">
        <p className="font-display text-lg font-extrabold tracking-tight">Notifications</p>
        <div className="flex items-center gap-1">
          {unread > 0 && (
            <button type="button" onClick={markAll} className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold text-brand transition hover:bg-tint">
              <CheckCheck className="h-4 w-4" /> Mark all read
            </button>
          )}
          <Link href="/notifications#settings" onClick={onClose} aria-label="Email settings" title="Email settings" className="flex h-8 w-8 items-center justify-center rounded-lg text-mute transition hover:bg-wash hover:text-ink"><Settings2 className="h-4 w-4" /></Link>
          <button type="button" onClick={onClose} aria-label="Close notifications" className="flex h-8 w-8 items-center justify-center rounded-lg text-mute transition hover:bg-wash hover:text-ink sm:hidden"><X className="h-4 w-4" /></button>
        </div>
      </div>

      <div role="tablist" aria-label="Show" className="flex gap-1 border-b border-line px-4">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`relative -mb-px px-3 pb-2.5 pt-1 text-sm font-semibold transition ${tab === t.id ? "text-brand" : "text-mute hover:text-ink"}`}
          >
            {t.label}
            {t.id === "unread" && unread > 0 && <span className="ml-1.5 rounded-full bg-brand px-1.5 py-0.5 text-[10px] font-bold text-white">{unread > 99 ? "99+" : unread}</span>}
            {tab === t.id && <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-brand" />}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto overscroll-contain px-2 py-2">
        {error && <p role="alert" className="mx-3 my-2 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        {items === null ? (
          <div className="space-y-2 p-2"><Skeleton className="h-16" /><Skeleton className="h-16" /><Skeleton className="h-16" /></div>
        ) : items.length === 0 ? (
          <Empty tab={tab} />
        ) : (
          byDay(items).map((section) => (
            <section key={section.label} aria-label={section.label}>
              <p className="px-3 pb-1 pt-3 text-[11px] font-bold uppercase tracking-wider text-mute">{section.label}</p>
              <ul className="space-y-1">
                {section.items.map((item) => (
                  <NotificationRow key={item.id} item={item} compact onNavigate={onClose} onChange={(next) => change(item.id, next)} />
                ))}
              </ul>
            </section>
          ))
        )}
      </div>

      <Link href="/notifications" onClick={onClose} className="block border-t border-line px-5 py-3 text-center text-sm font-semibold text-brand transition hover:bg-wash">See all notifications</Link>
    </div>
  );
}

function Empty({ tab }: { tab: InboxFilter }) {
  const text = {
    unread: ["You are all caught up", "Nothing unread right now."],
    invites: ["No invitations", "When a fest invites you to its team, you can answer here."],
  }[tab as "unread" | "invites"] ?? ["Nothing here yet", "Passes, registrations, announcements from your fests and committee work show up here."];
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-tint text-brand"><Bell className="h-5 w-5" /></div>
      <p className="mt-3 font-semibold">{text[0]}</p>
      <p className="mt-1 max-w-[16rem] text-sm text-mute">{text[1]}</p>
    </div>
  );
}
