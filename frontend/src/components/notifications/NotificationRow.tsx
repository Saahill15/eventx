"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  Award, Bell, BellRing, CalendarClock, Check, CircleDollarSign, ClipboardList, Clock, Crown, Handshake, IdCard,
  Mail, Megaphone, MoreHorizontal, ShieldCheck, Ticket, Trash2, Trophy, Undo2, UserPlus, Users, type LucideIcon,
} from "lucide-react";
import { ApiError } from "@/lib/api";
import { answerInvite, fullTime, markRead, markUnread, removeItem, timeAgo, type InboxItem } from "@/lib/inbox";

const ICONS: Record<string, { icon: LucideIcon; tone: string }> = {
  registration: { icon: Ticket, tone: "bg-tint text-brand" },
  pass: { icon: IdCard, tone: "bg-tint text-brand" },
  waitlist: { icon: Clock, tone: "bg-amber-50 text-amber-700" },
  payment: { icon: CircleDollarSign, tone: "bg-emerald-50 text-emerald-700" },
  certificate: { icon: Award, tone: "bg-amber-50 text-amber-700" },
  event_update: { icon: CalendarClock, tone: "bg-orange-50 text-orange-700" },
  reminder: { icon: BellRing, tone: "bg-tint text-brand" },
  announcement: { icon: Megaphone, tone: "bg-violet-50 text-violet-700" },
  contingent: { icon: Users, tone: "bg-sky-50 text-sky-700" },
  competition: { icon: Trophy, tone: "bg-amber-50 text-amber-700" },
  fest_invite: { icon: UserPlus, tone: "bg-emerald-50 text-emerald-700" },
  fest_invite_answer: { icon: UserPlus, tone: "bg-tint text-brand" },
  task: { icon: ClipboardList, tone: "bg-sky-50 text-sky-700" },
  meeting: { icon: CalendarClock, tone: "bg-sky-50 text-sky-700" },
  shift: { icon: Clock, tone: "bg-sky-50 text-sky-700" },
  finance: { icon: CircleDollarSign, tone: "bg-emerald-50 text-emerald-700" },
  transfer: { icon: Crown, tone: "bg-amber-50 text-amber-700" },
  fest_review: { icon: ShieldCheck, tone: "bg-tint text-brand" },
  fest_submitted: { icon: Handshake, tone: "bg-tint text-brand" },
  student: { icon: IdCard, tone: "bg-emerald-50 text-emerald-700" },
  account: { icon: ShieldCheck, tone: "bg-wash text-ink" },
  platform: { icon: Mail, tone: "bg-brand text-white" },
};

const INVITE_STATUS: Record<string, string> = { accepted: "You accepted", declined: "You declined", cancelled: "Withdrawn by the fest" };

/** One notification. Opening it marks it read and goes to its page; invitations can be answered right here. */
export function NotificationRow({ item, compact = false, onChange, onNavigate }: {
  item: InboxItem;
  compact?: boolean;
  onChange: (next: InboxItem | null) => void; // null when it was removed
  onNavigate?: () => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [menu, setMenu] = useState(false);
  const meta = ICONS[item.kind] ?? { icon: Bell, tone: "bg-wash text-ink" };
  const Icon = meta.icon;
  const openInvite = item.kind === "fest_invite" && item.invite_status === "pending" && item.invite_id;

  const open = async () => {
    if (!item.read) markRead(item.id).then((next) => onChange(next)).catch(() => {});
    if (item.link) {
      onNavigate?.();
      router.push(item.link);
    }
  };

  const run = async (fn: () => Promise<unknown>, after: (r: unknown) => void) => {
    setBusy(true); setError(""); setMenu(false);
    try { after(await fn()); } catch (e) {
      setError(e instanceof ApiError && e.status === 403 && openInvite
        ? "Only verified students can join a fest team. Verify your student status, then accept again."
        : e instanceof Error ? e.message : "That did not work.");
    }
    setBusy(false);
  };

  const answer = (accept: boolean) => run(() => answerInvite(item.invite_id as number, accept), () =>
    onChange({ ...item, read: true, invite_status: accept ? "accepted" : "declined" }));

  return (
    <li className={`group relative flex gap-3 rounded-2xl transition ${compact ? "px-3 py-3" : "px-4 py-4"} ${item.read ? "hover:bg-wash/70" : "bg-tint/60 hover:bg-tint"}`}>
      <div className={`flex shrink-0 items-center justify-center rounded-xl ${compact ? "h-9 w-9" : "h-11 w-11"} ${meta.tone}`}><Icon className={compact ? "h-4 w-4" : "h-5 w-5"} aria-hidden /></div>
      <div className="min-w-0 flex-1">
        <button type="button" onClick={open} className="block w-full text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand" disabled={!item.link && item.read}>
          <span className="flex items-start gap-2">
            <span className={`min-w-0 flex-1 ${compact ? "text-[0.9rem]" : "text-[0.95rem]"} leading-snug ${item.read ? "font-medium text-ink" : "font-semibold text-ink"}`}>{item.title}</span>
            <time dateTime={item.created_at} title={fullTime(item.created_at)} className={`flex shrink-0 items-center gap-1.5 pt-0.5 text-xs ${item.read ? "text-mute" : "font-semibold text-brand"}`}>
              {!item.read && <span className="h-2 w-2 rounded-full bg-brand" aria-hidden />}
              {timeAgo(item.created_at)}
            </time>
            {!item.read && <span className="sr-only">Unread</span>}
          </span>
          <span className={`mt-0.5 block text-sm text-mute ${compact ? "line-clamp-2" : "line-clamp-3"}`}>{item.body}</span>
          {(item.fest_name || item.event_title) && (
            <span className="mt-1.5 flex flex-wrap gap-1.5">
              {item.fest_name && <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-mute ring-1 ring-line">{item.fest_name}</span>}
              {item.event_title && <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-mute ring-1 ring-line">{item.event_title}</span>}
            </span>
          )}
        </button>

        {openInvite && (
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => answer(true)} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-brand px-4 text-sm font-semibold text-white transition hover:bg-brand-lift disabled:opacity-50"><Check className="h-3.5 w-3.5" /> Accept</button>
            <button type="button" disabled={busy} onClick={() => answer(false)} className="inline-flex h-8 items-center rounded-full bg-white px-4 text-sm font-semibold text-ink ring-1 ring-line transition hover:bg-wash disabled:opacity-50">Decline</button>
          </div>
        )}
        {item.kind === "fest_invite" && item.invite_status && INVITE_STATUS[item.invite_status] && (
          <p className="mt-2 text-xs font-semibold text-mute">{INVITE_STATUS[item.invite_status]}</p>
        )}
        {error && (
          <p role="alert" className="mt-2 text-sm text-red-700">
            {error}{" "}
            {openInvite && <Link href="/profile#student" onClick={onNavigate} className="font-semibold underline">Verify now</Link>}
          </p>
        )}
      </div>

      {item.source === "notice" && (
        <div className="relative shrink-0 self-start">
          <button type="button" onClick={() => setMenu((v) => !v)} aria-label="More actions" aria-haspopup="menu" aria-expanded={menu}
            className={`flex h-8 w-8 items-center justify-center rounded-lg text-mute transition hover:bg-white hover:text-ink ${menu ? "bg-white text-ink" : "opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100"}`}>
            <MoreHorizontal className="h-4 w-4" />
          </button>
          {menu && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setMenu(false)} aria-hidden />
              <div role="menu" className="absolute right-0 top-9 z-20 w-48 overflow-hidden rounded-xl bg-white py-1 text-sm shadow-[var(--shadow-pop)] ring-1 ring-line">
                {item.read ? (
                  <button role="menuitem" type="button" onClick={() => run(() => markUnread(item.id), (r) => onChange(r as InboxItem))} className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-wash"><Undo2 className="h-4 w-4 text-mute" /> Mark as unread</button>
                ) : (
                  <button role="menuitem" type="button" onClick={() => run(() => markRead(item.id), (r) => onChange(r as InboxItem))} className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-wash"><Check className="h-4 w-4 text-mute" /> Mark as read</button>
                )}
                {!openInvite && (
                  <button role="menuitem" type="button" onClick={() => run(() => removeItem(item.id), () => onChange(null))} className="flex w-full items-center gap-2 px-3 py-2 text-left text-red-700 hover:bg-red-50"><Trash2 className="h-4 w-4" /> Remove</button>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </li>
  );
}
