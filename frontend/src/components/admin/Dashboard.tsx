"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AlertTriangle, ArrowUpRight, BadgeCheck, CalendarClock, ClipboardCheck, CreditCard, Megaphone, Settings2 } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { rupee, stamp, type AdminStats } from "@/lib/admin";
import { Skeleton, ErrorNote } from "@/components/ui/bits";
import { greeting, PageHeader } from "@/components/shell/WorkspaceShell";
import { Tag } from "./kit";

type Metric = "signups" | "passes" | "registrations" | "revenue";
const METRICS: { id: Metric; label: string; money?: boolean }[] = [
  { id: "signups", label: "New accounts" },
  { id: "passes", label: "Entry passes" },
  { id: "registrations", label: "Event registrations" },
  { id: "revenue", label: "Money collected", money: true },
];

const shortDay = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });

/** One measure over the last 14 days: thin bars from a shared baseline, a tooltip on hover or focus, and a table for screen readers. */
function MiniBars({ label, data, money = false }: { label: string; data: { day: string; value: number }[]; money?: boolean }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const total = data.slice(-7).reduce((s, d) => s + d.value, 0);
  const fmt = (n: number) => (money ? rupee(n) : n.toLocaleString("en-IN"));
  const shown = hover !== null ? data[hover] : null;
  return (
    <section className="card p-5" aria-label={`${label}, last 14 days`}>
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-[13px] text-mute">{label}</h3>
        <span className="text-[12px] text-mute">14 days</span>
      </div>
      <p className="mt-1 text-[26px] font-semibold leading-none tracking-tight tabular-nums">{fmt(total)}</p>
      <p className="mt-1 h-5 text-[12px] text-mute" aria-live="polite">{shown ? `${shortDay(shown.day)}: ${fmt(shown.value)}` : "in the last 7 days"}</p>
      <div className="relative mt-3 flex h-20 items-end gap-[2px] border-b border-[var(--ws-border)]" onMouseLeave={() => setHover(null)}>
        {data.map((d, i) => (
          <button
            key={d.day}
            type="button"
            tabIndex={0}
            aria-label={`${shortDay(d.day)}: ${fmt(d.value)}`}
            onMouseEnter={() => setHover(i)}
            onFocus={() => setHover(i)}
            onBlur={() => setHover(null)}
            className="group flex h-full flex-1 items-end focus-visible:outline-none"
          >
            <span
              className={`block w-full rounded-t-[4px] transition-colors ${hover === i ? "bg-[var(--ws-accent-deep)]" : "bg-[var(--ws-accent)]"} ${d.value === 0 ? "opacity-0" : ""} group-focus-visible:ring-2 group-focus-visible:ring-[var(--ws-accent)] group-focus-visible:ring-offset-2`}
              style={{ height: `${Math.max(d.value > 0 ? 4 : 0, (d.value / max) * 100)}%` }}
            />
          </button>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[11px] text-mute"><span>{shortDay(data[0].day)}</span><span>Today</span></div>
      <table className="sr-only">
        <caption>{label}, day by day</caption>
        <thead><tr><th>Day</th><th>{label}</th></tr></thead>
        <tbody>{data.map((d) => <tr key={d.day}><td>{shortDay(d.day)}</td><td>{fmt(d.value)}</td></tr>)}</tbody>
      </table>
    </section>
  );
}

function Tile({ label, value, hint, href }: { label: string; value: string | number; hint?: string; href?: string }) {
  const body = (
    <>
      <p className="text-[13px] text-mute">{label}</p>
      <p className="mt-1 text-[24px] font-semibold leading-none tracking-tight tabular-nums">{value}</p>
      {hint && <p className="mt-1.5 text-[12px] text-mute">{hint}</p>}
    </>
  );
  return href ? <Link href={href} className="card block p-5 transition hover:bg-ink/[0.015]">{body}</Link> : <div className="card p-5">{body}</div>;
}

function Queue({ href, icon, label, count, urgent = false }: { href: string; icon: React.ReactNode; label: string; count: number; urgent?: boolean }) {
  return (
    <Link href={href} className="flex items-center justify-between gap-3 border-b border-[var(--ws-border)] px-5 py-3.5 last:border-b-0 hover:bg-ink/[0.015]">
      <span className="flex items-center gap-3 text-[14px]"><span className="text-mute">{icon}</span>{label}</span>
      {count > 0 ? <Tag tone={urgent ? "red" : "amber"}>{count}</Tag> : <span className="text-[13px] text-mute">None</span>}
    </Link>
  );
}

export function Dashboard() {
  const { user } = useAuth();
  const [s, setS] = useState<AdminStats | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<AdminStats>("/api/admin/stats").then(setS).catch((e) => setError(e instanceof Error ? e.message : "Could not load the dashboard."));
  }, []);

  const paused = s ? [!s.settings.signups_open && "new accounts", !s.settings.fest_submissions_open && "fest submissions", !s.settings.payments_open && "online payments"].filter(Boolean) as string[] : [];

  return (
    <div className="space-y-6">
      <PageHeader title={greeting(user?.first_name)} sub="Everything happening on HiveOut, and what needs you." />
      <ErrorNote>{error}</ErrorNote>

      {paused.length > 0 && (
        <Link href="/admin/system" className="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[14px] text-amber-900">
          <AlertTriangle className="h-4 w-4 shrink-0" /> Paused right now: {paused.join(", ")}. <span className="ml-auto font-semibold underline">Change</span>
        </Link>
      )}

      {!s ? <Skeleton className="h-64" /> : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {METRICS.map((m) => <MiniBars key={m.id} label={m.label} money={m.money} data={s.series.map((d) => ({ day: d.day, value: d[m.id] }))} />)}
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Tile label="People" value={s.totals.users.toLocaleString("en-IN")} hint={`${s.totals.organizers} organisers · ${s.totals.verified_students} verified students`} href="/admin/users" />
            <Tile label="Fests" value={s.totals.fests} hint={`${s.totals.fests_live} live`} href="/admin/fests" />
            <Tile label="Passes" value={s.totals.passes.toLocaleString("en-IN")} hint={`${s.totals.checked_in} scanned in at the gate`} href="/admin/passes" />
            <Tile label="Money kept" value={rupee(s.totals.revenue)} hint={`${s.totals.payments} payments · ${rupee(s.totals.refunded)} refunded`} href="/admin/payments" />
          </div>

          <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
            <section className="card overflow-hidden">
              <div className="flex h-12 items-center border-b border-[var(--ws-border)] px-5"><h2 className="text-[14px] font-semibold">Waiting for you</h2></div>
              <Queue href="/admin/reviews" icon={<ClipboardCheck className="h-4 w-4" />} label="Fests to review" count={s.queues.fests_in_review} />
              <Queue href="/admin/verifications" icon={<BadgeCheck className="h-4 w-4" />} label="Student proofs to check" count={s.queues.proofs} />
              <Queue href="/admin/city" icon={<CalendarClock className="h-4 w-4" />} label="City events to approve" count={s.queues.city_events} />
              <Queue href="/admin/payments?status=refund_failed" icon={<CreditCard className="h-4 w-4" />} label="Refunds that failed" count={s.queues.refunds_failed} urgent />
              <Queue href="/admin/payments?status=created" icon={<CreditCard className="h-4 w-4" />} label="Payments left open over an hour" count={s.queues.payments_open} />
            </section>

            <section className="card overflow-hidden">
              <div className="flex h-12 items-center justify-between border-b border-[var(--ws-border)] px-5">
                <h2 className="text-[14px] font-semibold">Busiest fests</h2>
                <Link href="/admin/fests" className="text-[13px] text-mute hover:text-ink">All fests</Link>
              </div>
              {s.top_fests.length === 0 ? <p className="px-5 py-8 text-center text-[14px] text-mute">No passes yet.</p> : (
                <table className="w-full text-[14px]">
                  <thead className="text-left text-[12px] uppercase tracking-wider text-mute">
                    <tr><th className="px-5 py-2 font-semibold">Fest</th><th className="px-3 py-2 text-right font-semibold">Passes</th><th className="hidden px-3 py-2 text-right font-semibold sm:table-cell">Registrations</th><th className="px-5 py-2 text-right font-semibold">Money</th></tr>
                  </thead>
                  <tbody>
                    {s.top_fests.map((f) => (
                      <tr key={f.slug} className="border-t border-[var(--ws-border)]">
                        <td className="px-5 py-2.5"><Link href={`/admin/fests/${f.slug}`} className="font-medium hover:underline">{f.name}</Link> {f.status !== "live" && <Tag>offline</Tag>}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{f.passes}</td>
                        <td className="hidden px-3 py-2.5 text-right tabular-nums sm:table-cell">{f.registrations}</td>
                        <td className="px-5 py-2.5 text-right tabular-nums">{rupee(f.revenue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </div>

          <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
            <section className="card overflow-hidden">
              <div className="flex h-12 items-center justify-between border-b border-[var(--ws-border)] px-5">
                <h2 className="text-[14px] font-semibold">Recent admin actions</h2>
                <Link href="/admin/audit" className="text-[13px] text-mute hover:text-ink">Full log</Link>
              </div>
              {s.recent_actions.length === 0 ? <p className="px-5 py-8 text-center text-[14px] text-mute">Nothing yet.</p> : (
                <ul>
                  {s.recent_actions.map((a) => (
                    <li key={a.id} className="flex items-start justify-between gap-3 border-b border-[var(--ws-border)] px-5 py-3 last:border-b-0">
                      <div className="min-w-0"><p className="text-[14px]">{a.summary}</p><p className="text-[12px] text-mute">{a.admin?.name ?? "HiveOut"}</p></div>
                      <span className="shrink-0 text-[12px] text-mute">{stamp(a.created_at)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section className="card space-y-1 p-5">
              <h2 className="mb-2 text-[14px] font-semibold">Quick actions</h2>
              {[
                { href: "/admin/broadcast", icon: <Megaphone className="h-4 w-4" />, label: "Send a message to everyone or a fest" },
                { href: "/admin/system", icon: <Settings2 className="h-4 w-4" />, label: "Site banner and pause switches" },
                { href: "/admin/reviews", icon: <ClipboardCheck className="h-4 w-4" />, label: "Review submitted fests" },
                { href: "/admin/users", icon: <BadgeCheck className="h-4 w-4" />, label: "Find a person" },
              ].map((q) => (
                <Link key={q.href} href={q.href} className="flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-[14px] hover:bg-wash">
                  <span className="flex items-center gap-3"><span className="text-mute">{q.icon}</span>{q.label}</span><ArrowUpRight className="h-4 w-4 text-mute" />
                </Link>
              ))}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
