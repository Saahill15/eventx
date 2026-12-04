"use client";

import { Bell, CheckCheck, Inbox, Loader2, MailWarning, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  FILTERS, byDay, clearRead, loadEmailPrefs, loadInbox, onInboxChange, readAll, saveEmailPrefs,
  type EmailPrefs, type InboxFilter, type InboxGroup, type InboxItem,
} from "@/lib/inbox";
import { Skeleton } from "@/components/ui/bits";
import { NotificationRow } from "./NotificationRow";

/** The whole notification centre: every notice and announcement, filtered by kind, and which of them also come by email. */
export function NotificationCentre() {
  const [filter, setFilter] = useState<InboxFilter>("all");
  const [items, setItems] = useState<InboxItem[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [unread, setUnread] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  const load = useCallback(() => {
    loadInbox(filter, undefined, 30)
      .then((page) => { setItems(page.items); setHasMore(page.has_more); setUnread(page.unread); setError(""); })
      .catch((e) => { setError(e instanceof Error ? e.message : "Could not load your notifications."); setItems([]); });
  }, [filter]);

  useEffect(() => { setItems(null); load(); }, [load]);
  useEffect(() => onInboxChange(() => {
    // keep the unread figure right after changes made in the bell or a row
    loadInbox(filter, undefined, 1).then((p) => setUnread(p.unread)).catch(() => {});
  }), [filter]);

  const more = async () => {
    if (!items?.length) return;
    setLoadingMore(true);
    try {
      const page = await loadInbox(filter, items[items.length - 1].created_at, 30);
      const seen = new Set(items.map((i) => i.id));
      setItems([...items, ...page.items.filter((i) => !seen.has(i.id))]);
      setHasMore(page.has_more);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load more."); }
    setLoadingMore(false);
  };

  const change = (id: string, next: InboxItem | null) =>
    setItems((list) => list && (next ? list.map((i) => (i.id === id ? next : i)) : list.filter((i) => i.id !== id)));

  const markAll = async () => {
    await readAll().catch(() => {});
    setUnread(0);
    setItems((list) => list && (filter === "unread" ? [] : list.map((i) => ({ ...i, read: true }))));
  };

  const clear = async () => {
    try {
      const r = await clearRead();
      setNote(r.removed ? `Removed ${r.removed} read notification${r.removed === 1 ? "" : "s"}.` : "Nothing read to remove.");
      load();
    } catch (e) { setError(e instanceof Error ? e.message : "That did not work."); }
  };

  return (
    <div className="grid gap-8 pb-16 lg:grid-cols-[15rem_1fr]">
      <nav aria-label="Filter notifications" className="lg:sticky lg:top-24 lg:self-start">
        <ul className="-mx-1 flex gap-1 overflow-x-auto pb-1 lg:mx-0 lg:flex-col lg:overflow-visible">
          {FILTERS.map((f) => (
            <li key={f.id} className="shrink-0">
              <button
                type="button"
                onClick={() => { setFilter(f.id); setNote(""); }}
                aria-current={filter === f.id ? "true" : undefined}
                className={`flex w-full items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold transition ${filter === f.id ? "bg-brand text-white" : "text-ink hover:bg-wash"}`}
              >
                {f.label}
                {f.id === "unread" && unread > 0 && <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${filter === f.id ? "bg-white text-brand" : "bg-brand text-white"}`}>{unread}</span>}
              </button>
            </li>
          ))}
          <li className="shrink-0 lg:mt-4 lg:border-t lg:border-line lg:pt-4">
            <a href="#settings" className="flex items-center rounded-xl px-3.5 py-2.5 text-sm font-semibold text-mute transition hover:bg-wash hover:text-ink">Email settings</a>
          </li>
        </ul>
      </nav>

      <div className="min-w-0 space-y-10">
        <section aria-labelledby="inbox-h" className="card overflow-hidden p-0">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
            <div>
              <h2 id="inbox-h" className="font-display text-xl font-semibold">{FILTERS.find((f) => f.id === filter)?.label}</h2>
              <p className="text-sm text-mute">{unread > 0 ? `${unread} unread` : "You are all caught up"}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={markAll} disabled={unread === 0} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-tint px-4 text-sm font-semibold text-brand transition hover:bg-[#d6dcf1] disabled:opacity-50"><CheckCheck className="h-4 w-4" /> Mark all read</button>
              <button type="button" onClick={clear} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-4 text-sm font-semibold text-ink ring-1 ring-line transition hover:bg-wash"><Trash2 className="h-4 w-4" /> Clear read</button>
            </div>
          </div>
          {note && <p className="mx-5 mt-4 rounded-xl bg-wash px-4 py-2.5 text-sm sm:mx-6">{note}</p>}
          {error && <p role="alert" className="mx-5 mt-4 rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-700 sm:mx-6">{error}</p>}
          <div className="px-2 py-3 sm:px-3">
            {items === null ? (
              <div className="space-y-2 p-3"><Skeleton className="h-20" /><Skeleton className="h-20" /><Skeleton className="h-20" /></div>
            ) : items.length === 0 ? (
              <div className="flex flex-col items-center px-6 py-16 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-tint text-brand"><Inbox className="h-6 w-6" /></div>
                <p className="mt-4 font-display text-lg font-semibold">{filter === "unread" ? "You are all caught up" : "Nothing here yet"}</p>
                <p className="mt-1 max-w-sm text-sm text-mute">Your passes and registrations, announcements from fests you hold a pass for, points for your college and committee work all show up here.</p>
              </div>
            ) : (
              byDay(items).map((section) => (
                <section key={section.label} aria-label={section.label}>
                  <p className="px-4 pb-1.5 pt-4 text-xs font-bold uppercase tracking-wider text-mute">{section.label}</p>
                  <ul className="space-y-1">
                    {section.items.map((item) => <NotificationRow key={item.id} item={item} onChange={(next) => change(item.id, next)} />)}
                  </ul>
                </section>
              ))
            )}
            {hasMore && (
              <div className="flex justify-center py-4">
                <button type="button" onClick={more} disabled={loadingMore} className="inline-flex h-10 items-center gap-2 rounded-full bg-white px-5 text-sm font-semibold ring-1 ring-line transition hover:bg-wash disabled:opacity-60">
                  {loadingMore && <Loader2 className="h-4 w-4 animate-spin" />} Show older
                </button>
              </div>
            )}
          </div>
        </section>

        <EmailSettings />
      </div>
    </div>
  );
}

function EmailSettings() {
  const [prefs, setPrefs] = useState<EmailPrefs | null>(null);
  const [saving, setSaving] = useState<InboxGroup | null>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    loadEmailPrefs().then(setPrefs).catch((e) => setError(e instanceof Error ? e.message : "Could not load your email settings."));
  }, []);

  useEffect(() => {
    // arriving from an email's "choose which emails you get" link
    if (window.location.hash === "#settings") document.getElementById("settings")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [prefs]);

  const toggle = async (id: InboxGroup, on: boolean) => {
    if (!prefs) return;
    setSaving(id); setError(""); setSaved(false);
    setPrefs({ ...prefs, groups: prefs.groups.map((g) => (g.id === id ? { ...g, on } : g)) });
    try {
      setPrefs(await saveEmailPrefs({ [id]: on }));
      setSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save that.");
      setPrefs({ ...prefs });
    }
    setSaving(null);
  };

  return (
    <section id="settings" aria-labelledby="settings-h" className="card scroll-mt-24 p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-tint text-brand"><Bell className="h-5 w-5" /></div>
        <div>
          <h2 id="settings-h" className="font-display text-xl font-semibold">Email settings</h2>
          <p className="mt-0.5 text-sm text-mute">
            Everything always shows here under the bell. Choose what also comes by email{prefs?.email ? <> to <span className="font-semibold text-ink">{prefs.email}</span></> : null}.
          </p>
        </div>
      </div>

      {prefs && !prefs.mail_ready && (
        <p className="mt-4 flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900"><MailWarning className="mt-0.5 h-4 w-4 shrink-0" /> Email is not switched on for this site yet, so for now notifications only show here.</p>
      )}
      {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-700">{error}</p>}

      {prefs === null ? (
        <div className="mt-5 space-y-3"><Skeleton className="h-14" /><Skeleton className="h-14" /><Skeleton className="h-14" /></div>
      ) : (
        <ul className="mt-5 divide-y divide-line">
          {prefs.groups.map((g) => (
            <li key={g.id} className="flex items-center justify-between gap-4 py-4">
              <div className="min-w-0">
                <p className="font-semibold">{({ events: "Passes and events", announcements: "Fest announcements", competition: "Visiting college and competition", committee: "Committee work" } as Record<string, string>)[g.id] ?? g.id}</p>
                <p className="mt-0.5 text-sm text-mute">{g.label}</p>
              </div>
              <Switch on={g.on} busy={saving === g.id} label={g.label} onChange={(on) => toggle(g.id, on)} />
            </li>
          ))}
          <li className="flex items-center justify-between gap-4 py-4">
            <div className="min-w-0">
              <p className="font-semibold">Your account</p>
              <p className="mt-0.5 text-sm text-mute">Password changes, sign-in methods, your student check and access to HiveOut. These always come by email, to keep your account safe.</p>
            </div>
            <Switch on busy={false} label="Account emails" disabled onChange={() => {}} />
          </li>
        </ul>
      )}
      <p aria-live="polite" className="mt-2 h-5 text-sm text-mute">{saved ? "Saved." : ""}</p>
    </section>
  );
}

function Switch({ on, busy, label, disabled = false, onChange }: { on: boolean; busy: boolean; label: string; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled || busy}
      onClick={() => onChange(!on)}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed ${on ? "bg-brand" : "bg-line"} ${disabled ? "opacity-60" : ""}`}
    >
      <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition ${on ? "translate-x-6" : "translate-x-1"}`} />
    </button>
  );
}
