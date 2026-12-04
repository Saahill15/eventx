import { api } from "./api";

/** One line of the notification centre: a notice kept for this person, or an announcement from a fest they hold a pass for. */
export interface InboxItem {
  id: string; // "n12" for a notice, "a5" for an announcement
  source: "notice" | "announcement";
  kind: string;
  group: InboxGroup;
  title: string;
  body: string;
  link: string | null;
  created_at: string;
  read: boolean;
  fest_slug: string | null;
  fest_name: string | null;
  event_title: string | null;
  invite_id: number | null;
  invite_status: "pending" | "accepted" | "declined" | "cancelled" | null;
  role: string | null;
}

export type InboxGroup = "events" | "announcements" | "competition" | "committee" | "account";
export type InboxFilter = "all" | "unread" | "invites" | InboxGroup;

export interface InboxPage {
  items: InboxItem[];
  unread: number;
  has_more: boolean;
}

export interface UnreadCount {
  count: number;
  notices: number;
  announcements: number;
}

export interface EmailPrefs {
  email: string | null;
  mail_ready: boolean;
  groups: { id: InboxGroup; label: string; on: boolean }[];
}

export const FILTERS: { id: InboxFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "unread", label: "Unread" },
  { id: "invites", label: "Invitations" },
  { id: "events", label: "Passes and events" },
  { id: "announcements", label: "Announcements" },
  { id: "competition", label: "Competition" },
  { id: "committee", label: "Committee" },
  { id: "account", label: "Account" },
];

export const GROUP_NAMES: Record<InboxGroup, string> = {
  events: "Passes and events",
  announcements: "Announcements",
  competition: "Competition",
  committee: "Committee work",
  account: "Your account",
};

// ─── calls ───────────────────────────────────────────────────────────────────

export function loadInbox(filter: InboxFilter, before?: string, limit = 30) {
  const q = new URLSearchParams({ filter, limit: String(limit) });
  if (before) q.set("before", before);
  return api<InboxPage>(`/api/users/me/inbox?${q}`);
}

export const unreadCount = () => api<UnreadCount>("/api/users/me/inbox/unread-count");
export const readAll = () => api<UnreadCount>("/api/users/me/inbox/read-all", { method: "POST" }).then(changed);
export const clearRead = () => api<{ removed: number }>("/api/users/me/inbox/read", { method: "DELETE" }).then(changed);
export const markRead = (id: string) => api<InboxItem>(`/api/users/me/inbox/${id}/read`, { method: "POST" }).then(changed);
export const markUnread = (id: string) => api<InboxItem>(`/api/users/me/inbox/${id}/unread`, { method: "POST" }).then(changed);
export const removeItem = (id: string) => api<void>(`/api/users/me/inbox/${id}`, { method: "DELETE" }).then(changed);
export const answerInvite = (inviteId: number, accept: boolean) =>
  api(`/api/fest-invites/${inviteId}/${accept ? "accept" : "decline"}`, { method: "POST" }).then(changed);
export const loadEmailPrefs = () => api<EmailPrefs>("/api/users/me/email-prefs");
export const saveEmailPrefs = (prefs: Partial<Record<InboxGroup, boolean>>) =>
  api<EmailPrefs>("/api/users/me/email-prefs", { method: "PUT", body: { prefs } });

// ─── keep the bell and the page in step ──────────────────────────────────────

const EVENT = "hiveout:inbox";

/** Tell every open bell and list that something changed, so they reload. Passes the value through, for use after a call. */
function changed<T>(value: T): T {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENT));
  return value;
}

export function onInboxChange(fn: () => void): () => void {
  window.addEventListener(EVENT, fn);
  return () => window.removeEventListener(EVENT, fn);
}

// ─── times ───────────────────────────────────────────────────────────────────

/** "just now", "5 min", "3 h", "yesterday", "Tue", "4 Dec" */
export function timeAgo(iso: string, now = new Date()): string {
  const then = new Date(iso);
  const mins = Math.floor((now.getTime() - then.getTime()) / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24 && then.getDate() === now.getDate()) return `${hours} h`;
  const days = dayDiff(then, now);
  if (days === 1) return "yesterday";
  if (days < 7) return then.toLocaleDateString("en-IN", { weekday: "short" });
  return then.toLocaleDateString("en-IN", { day: "numeric", month: "short", ...(then.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}) });
}

export function fullTime(iso: string): string {
  return new Date(iso).toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

function dayDiff(then: Date, now: Date): number {
  const a = new Date(then.getFullYear(), then.getMonth(), then.getDate());
  const b = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

/** Splits a newest-first list into Today, Yesterday, This week and Earlier, leaving out empty sections. */
export function byDay(items: InboxItem[], now = new Date()): { label: string; items: InboxItem[] }[] {
  const sections: { label: string; items: InboxItem[] }[] = [
    { label: "Today", items: [] }, { label: "Yesterday", items: [] }, { label: "This week", items: [] }, { label: "Earlier", items: [] },
  ];
  for (const item of items) {
    const d = dayDiff(new Date(item.created_at), now);
    sections[d <= 0 ? 0 : d === 1 ? 1 : d < 7 ? 2 : 3].items.push(item);
  }
  return sections.filter((s) => s.items.length > 0);
}
