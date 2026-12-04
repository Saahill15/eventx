/** Shapes the admin console's control API answers with (backend: app/routes/admin_console.py). */

export interface Person { id: number; name: string; email: string | null }
export interface Paged<T> { items: T[]; total: number }

export interface SiteSettings {
  banner: { on: boolean; text: string; link: string; tone: "info" | "warn" | "ok" };
  signups_open: boolean;
  fest_submissions_open: boolean;
  payments_open: boolean;
}

export interface AdminAction {
  id: number; admin: Person | null; action: string; target_type: string | null; target_id: string | null;
  summary: string; detail: Record<string, unknown> | null; created_at: string;
}

export interface AdminStats {
  totals: {
    users: number; members: number; organizers: number; admins: number; suspended: number; verified_students: number;
    fests: number; fests_live: number; events: number; events_upcoming: number; passes: number; checked_in: number;
    registrations: number; contingents: number; revenue: number; refunded: number; payments: number;
  };
  week: { signups: number; passes: number; registrations: number; revenue: number };
  series: { day: string; signups: number; passes: number; registrations: number; revenue: number }[];
  queues: { fests_in_review: number; proofs: number; city_events: number; refunds_failed: number; refunds_pending: number; payments_open: number };
  top_fests: { slug: string; name: string; status: string; passes: number; events: number; registrations: number; revenue: number }[];
  recent_actions: AdminAction[];
  settings: SiteSettings;
}

export interface AdminFestRow {
  id: number; slug: string; name: string; college: string | null; status: "live" | "draft"; review_status: string;
  start_date: string | null; end_date: string | null; dates_tba: boolean; created_at: string | null; submitted_at: string | null;
  owners: string[]; events: number; passes: number; checked_in: number; registrations: number; revenue: number;
}

export interface AdminFestSummary {
  id: number; slug: string; name: string; tagline: string | null; status: "live" | "draft"; review_status: string; review_note: string | null;
  college: string | null; start_date: string | null; end_date: string | null; dates_tba: boolean; created_at: string | null;
  submitted_at: string | null; reviewed_at: string | null; banner_url: string | null; logo_url: string | null; short_link: string | null;
  contacts: { name: string | null; email: string | null; phone: string | null; faculty_name: string | null; faculty_email: string | null; faculty_phone: string | null };
  counts: { passes: number; checked_in: number; blocked: number; registrations: number; contingents: number; announcements: number; members: number };
  money: { collected: number; refunded: number; payments: number; failed_refunds: number };
  members: { user_id: number; name: string | null; email: string | null; role: string; title: string | null }[];
  events: { id: number; title: string; date: string; time: string | null; location: string | null; status: string | null; cancelled: boolean;
            requires_registration: boolean; is_paid: boolean; registrations: number; limit: number | null }[];
}

export interface AdminEventRow {
  id: number; title: string; type: "fest" | "city"; fest_slug: string | null; fest_name: string | null; organizer: Person | null;
  date: string; time: string | null; location: string | null; category: string | null; status: string | null; cancelled: boolean;
  cancel_reason: string | null; reject_reason: string | null; requires_registration: boolean; is_paid: boolean; price: number;
  limit: number | null; registrations: number;
}

export interface AdminUserRow {
  id: number; name: string; email: string | null; phone: string | null; role: "user" | "organizer" | "admin"; is_active: boolean;
  student_verified: boolean; created_at: string; google_linked: boolean; can_host_fests: boolean; can_host_city_events: boolean;
  college_ids: number[]; passes: number;
}

export interface AdminPass {
  id: number; user: Person | null; fest_slug: string | null; fest_name: string | null; status: "approved" | "blocked";
  checked_in: boolean; checked_in_at: string | null; created_at: string | null; registrations: number;
}

export interface AdminRegistration {
  id: number; user: Person | null; event_id: number; event_title: string | null; fest_slug: string | null; fest_name: string | null;
  approval_status: "pending" | "approved" | "rejected"; payment_status: "paid" | "unpaid"; awaiting_payment: boolean; amount_due: number;
  team: string | null; attended: boolean; created_at: string | null;
}

export interface AdminRefund { id: number; amount: number; status: "pending" | "done" | "failed"; reason: string | null; note: string | null; created_at: string | null }
export interface AdminPayment {
  id: number; order_id: string; purpose: string; description: string | null; user: Person | null; fest_id: number; fest_slug: string | null;
  fest_name: string | null; event_id: number | null; event_title: string | null; amount: number; status: string; method: string | null;
  paid_at: string | null; created_at: string | null; refunded: number; refundable: number; refunds: AdminRefund[];
}

export interface AdminContingent {
  id: number; fest_slug: string | null; fest_name: string | null; college_name: string; name: string | null; code: string | null;
  status: string; leader: Person | null; members: number; created_at: string | null;
}

export interface AdminAnnouncement {
  id: number; fest_slug: string | null; fest_name: string | null; event_title: string | null; title: string; body: string;
  author: Person | null; emailed: boolean; emails_sent: number; emails_failed: number; created_at: string | null;
}

export interface AdminShortLink {
  name: string; target_type: "fest" | "event"; target_id: number; target_name: string | null; target_path: string | null;
  created_by: Person | null; created_at: string | null;
}

export interface AdminNotice {
  id: number; user: Person | null; kind: string; group: string; title: string; body: string; link: string | null; created_at: string; read: boolean;
}

export interface AdminSystem {
  mail: { configured: boolean; from: string | null };
  payments: { configured: boolean; mode: string | null };
  google_sign_in: boolean;
  reminders: { running: boolean; every_minutes: number };
  database: { engine: string; revision: string | null };
  environment: string;
  site_url: string;
  notices: { total: number; last_day: number };
}

export interface AdminUserActivity {
  passes: AdminPass[];
  registrations: AdminRegistration[];
  payments: AdminPayment[];
  contingents: { id: number; fest_slug: string | null; fest_name: string | null; college_name: string; name: string | null; status: string }[];
  notices: { id: number; kind: string; title: string; created_at: string; read: boolean }[];
  admin_actions: AdminAction[];
}

/** Query string from an object, leaving out empty values. */
export function qs(params: Record<string, string | number | boolean | null | undefined>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "" && v !== "all") q.set(k, String(v));
  const s = q.toString();
  return s ? `?${s}` : "";
}

export const rupee = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

export function stamp(iso: string | null | undefined, withTime = true): string {
  if (!iso) return "—";
  const d = new Date(/[zZ]|[+-]\d\d:\d\d$/.test(iso) ? iso : `${iso}Z`);
  return d.toLocaleString("en-IN", { day: "numeric", month: "short", year: d.getFullYear() !== new Date().getFullYear() ? "numeric" : undefined, ...(withTime ? { hour: "numeric", minute: "2-digit" } : {}) });
}

/** Event dates are stored as the fest's local day and time, so they are shown as written. */
export function eventDay(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso.replace(/([zZ]|[+-]\d\d:\d\d)$/, "")).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}
