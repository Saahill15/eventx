"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ArrowUpRight, ExternalLink } from "lucide-react";
import { api } from "@/lib/api";
import { eventDay, rupee, stamp, type AdminFestRow, type AdminFestSummary } from "@/lib/admin";
import type { FestReview } from "@/lib/types";
import { Button } from "@/components/ui/Button";
import { ErrorNote, Skeleton } from "@/components/ui/bits";
import { PageHeader } from "@/components/shell/WorkspaceShell";
import { DataTable, Pager, SearchBox, Segmented, Select, Tag, Toolbar, usePaged, useAsk } from "./kit";
import { ChangeDirector, FestCard } from "./FestReviewsTab";
import { useAction } from "./shared";

const REVIEW: Record<string, { label: string; tone: "neutral" | "green" | "amber" | "red" }> = {
  draft: { label: "Draft", tone: "neutral" }, in_review: { label: "In review", tone: "amber" },
  changes_requested: { label: "Changes asked", tone: "amber" }, approved: { label: "Approved", tone: "green" }, rejected: { label: "Turned down", tone: "red" },
};

function dates(f: { start_date: string | null; end_date: string | null; dates_tba: boolean }) {
  if (f.dates_tba) return "Dates to be announced";
  if (!f.start_date) return "No dates";
  const d = (s: string) => new Date(`${s}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  return f.end_date && f.end_date !== f.start_date ? `${d(f.start_date)} – ${d(f.end_date)}` : d(f.start_date);
}

export function AdminFests() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<"all" | "live" | "draft">("all");
  const [review, setReview] = useState("all");
  const list = usePaged<AdminFestRow>("/api/admin/fests-all", { q, status, review });

  return (
    <div>
      <Toolbar>
        <SearchBox value={q} onChange={setQ} placeholder="Search fest, address or college" />
        <Segmented label="Live or not" value={status} onChange={setStatus} options={[{ id: "all", label: "All" }, { id: "live", label: "Live" }, { id: "draft", label: "Offline" }]} />
        <Select label="Review" value={review} onChange={setReview} options={[{ id: "all", label: "Any" }, ...Object.entries(REVIEW).map(([id, r]) => ({ id, label: r.label }))]} />
      </Toolbar>
      <ErrorNote>{list.error}</ErrorNote>
      <DataTable
        rows={list.data?.items}
        rowKey={(f) => f.id}
        onRow={(f) => router.push(`/admin/fests/${f.slug}`)}
        empty={{ title: "No fests found", body: "Try another search or filter." }}
        columns={[
          { label: "Fest", cell: (f) => <div className="min-w-0"><p className="font-medium">{f.name}</p><p className="text-[13px] text-mute">{f.college ?? "No college"} · /{f.slug}</p></div> },
          { label: "State", mobile: true, cell: (f) => <div className="flex flex-wrap gap-1.5">{f.status === "live" ? <Tag tone="green">Live</Tag> : <Tag>Offline</Tag>}<Tag tone={REVIEW[f.review_status]?.tone}>{REVIEW[f.review_status]?.label ?? f.review_status}</Tag></div> },
          { label: "Dates", cell: (f) => <span className="text-[13px]">{dates(f)}</span> },
          { label: "Director", cell: (f) => <span className="text-[13px]">{f.owners.join(", ") || "—"}</span> },
          { label: "Events", className: "text-right tabular-nums", cell: (f) => f.events },
          { label: "Passes", mobile: true, className: "text-right tabular-nums", cell: (f) => <span title={`${f.checked_in} scanned in`}>{f.passes}</span> },
          { label: "Registrations", className: "text-right tabular-nums", cell: (f) => f.registrations },
          { label: "Money", mobile: true, className: "text-right tabular-nums", cell: (f) => rupee(f.revenue) },
        ]}
      />
      {list.data && <Pager page={list.page} perPage={list.perPage} total={list.data.total} onPage={list.setPage} />}
    </div>
  );
}

function Count({ label, value, href }: { label: string; value: string | number; href?: string }) {
  const body = <><p className="text-[12px] text-mute">{label}</p><p className="mt-0.5 text-[20px] font-semibold tabular-nums">{value}</p></>;
  return href ? <Link href={href} className="rounded-lg p-3 transition hover:bg-wash">{body}</Link> : <div className="rounded-lg p-3">{body}</div>;
}

export function AdminFestDetail({ slug }: { slug: string }) {
  const [s, setS] = useState<AdminFestSummary | null>(null);
  const [review, setReview] = useState<FestReview | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(() => {
    api<AdminFestSummary>(`/api/admin/fests/${slug}/summary`).then((d) => { setS(d); setError(""); }).catch((e) => setError(e instanceof Error ? e.message : "Could not load this fest."));
    api<FestReview>(`/api/admin/fests/${slug}`).then(setReview).catch(() => {});
  }, [slug]);
  useEffect(() => { load(); }, [load]);
  const act = useAction(load);
  const [dialog, ask] = useAsk(load);

  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (!s) return <Skeleton className="h-96" />;

  const live = s.status === "live";
  return (
    <div className="space-y-5">
      {dialog}
      <PageHeader
        title={s.name}
        sub={<>{s.college ?? "No college"} · {dates(s)} {s.short_link && <>· short link <span className="font-mono">/{s.short_link}</span></>}</>}
        actions={<>
          <Button size="sm" variant="outline" href={`/dashboard/fests/${s.slug}`}>Open workspace <ArrowUpRight className="h-4 w-4" /></Button>
          {live && <Button size="sm" variant="outline" href={`/fests/${s.slug}`}>Public page <ExternalLink className="h-4 w-4" /></Button>}
          <Button size="sm" variant={live ? "outline" : "amber"} disabled={act.busy} onClick={() => ask({
            title: live ? `Take ${s.name} offline?` : `Put ${s.name} live?`,
            body: live ? "It disappears from the site straight away. Passes and registrations stay; nothing is refunded. The director is told." : "It appears on the site straight away and is marked approved. The director is told.",
            confirm: live ? "Take offline" : "Put live", danger: live,
            input: { label: "Note for the director", min: 0, max: 1000, type: "textarea", optional: true },
            run: (note) => api(`/api/admin/fests/${s.slug}/force-status`, { method: "POST", body: { status: live ? "draft" : "live", note: note || null } }),
          })}>{live ? "Take offline" : "Put live"}</Button>
        </>}
      />

      <div className="flex flex-wrap gap-1.5">
        {live ? <Tag tone="green">Live</Tag> : <Tag>Offline</Tag>}
        <Tag tone={REVIEW[s.review_status]?.tone}>{REVIEW[s.review_status]?.label ?? s.review_status}</Tag>
        {s.money.failed_refunds > 0 && <Tag tone="red">{s.money.failed_refunds} failed refund{s.money.failed_refunds > 1 ? "s" : ""}</Tag>}
      </div>
      {s.review_note && <p className="rounded-xl bg-wash px-4 py-3 text-[14px]"><span className="font-semibold">Last review note:</span> {s.review_note}</p>}

      <section className="card grid grid-cols-2 gap-1 p-2 sm:grid-cols-4 lg:grid-cols-8">
        <Count label="Passes" value={s.counts.passes} href={`/admin/passes?fest=${s.slug}`} />
        <Count label="Scanned in" value={s.counts.checked_in} href={`/admin/passes?fest=${s.slug}&state=checked_in`} />
        <Count label="Blocked" value={s.counts.blocked} href={`/admin/passes?fest=${s.slug}&state=blocked`} />
        <Count label="Registrations" value={s.counts.registrations} href={`/admin/registrations?fest=${s.slug}`} />
        <Count label="Colleges visiting" value={s.counts.contingents} href={`/admin/contingents?fest=${s.slug}`} />
        <Count label="Announcements" value={s.counts.announcements} href={`/admin/announcements?fest=${s.slug}`} />
        <Count label="Money kept" value={rupee(s.money.collected)} href={`/admin/payments?fest=${s.slug}`} />
        <Count label="Refunded" value={rupee(s.money.refunded)} href={`/admin/payments?fest=${s.slug}&status=refunded`} />
      </section>

      <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <section className="card overflow-hidden">
          <div className="flex h-12 items-center justify-between border-b border-[var(--ws-border)] px-5">
            <h2 className="text-[14px] font-semibold">Events <span className="font-normal text-mute">{s.events.length}</span></h2>
            <Link href={`/admin/events?fest=${s.slug}`} className="text-[13px] text-mute hover:text-ink">Manage events</Link>
          </div>
          {s.events.length === 0 ? <p className="px-5 py-8 text-center text-[14px] text-mute">No events yet.</p> : (
            <ul>
              {s.events.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--ws-border)] px-5 py-3 last:border-b-0">
                  <div className="min-w-0">
                    <p className="font-medium">{e.title} {e.cancelled && <Tag tone="red">Cancelled</Tag>} {e.status === "pending" && <Tag tone="amber">Not approved</Tag>}</p>
                    <p className="text-[13px] text-mute">{eventDay(e.date)}{e.time ? `, ${e.time}` : ""}{e.location ? ` · ${e.location}` : ""}</p>
                  </div>
                  <span className="text-[13px] tabular-nums text-mute">{e.requires_registration ? `${e.registrations}${e.limit ? ` / ${e.limit}` : ""} registered` : "Walk-in"}{e.is_paid ? " · paid" : ""}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="space-y-5">
          <section className="card overflow-hidden">
            <div className="flex h-12 items-center border-b border-[var(--ws-border)] px-5"><h2 className="text-[14px] font-semibold">Team <span className="font-normal text-mute">{s.members.length}</span></h2></div>
            <ul className="max-h-72 overflow-y-auto">
              {s.members.map((m) => (
                <li key={m.user_id} className="flex items-center justify-between gap-2 border-b border-[var(--ws-border)] px-5 py-2.5 last:border-b-0">
                  <div className="min-w-0"><p className="truncate text-[14px] font-medium">{m.name}</p><p className="truncate text-[12px] text-mute">{m.title ?? m.email}</p></div>
                  <Tag tone={m.role === "owner" ? "blue" : "neutral"}>{m.role === "owner" ? "Director" : m.role === "core" ? "Core" : "Volunteer"}</Tag>
                </li>
              ))}
            </ul>
            <div className="border-t border-[var(--ws-border)] px-5 py-3"><ChangeDirector slug={s.slug} onDone={load} /></div>
          </section>

          <section className="card p-5">
            <h2 className="mb-3 text-[14px] font-semibold">Contacts (private)</h2>
            <dl className="grid gap-3 text-[14px]">
              <div><dt className="text-[12px] text-mute">Student contact</dt><dd>{[s.contacts.name, s.contacts.email, s.contacts.phone].filter(Boolean).join(" · ") || "—"}</dd></div>
              <div><dt className="text-[12px] text-mute">Faculty</dt><dd>{[s.contacts.faculty_name, s.contacts.faculty_email, s.contacts.faculty_phone].filter(Boolean).join(" · ") || "—"}</dd></div>
              <div><dt className="text-[12px] text-mute">Created · submitted · reviewed</dt><dd>{stamp(s.created_at, false)} · {stamp(s.submitted_at, false)} · {stamp(s.reviewed_at, false)}</dd></div>
            </dl>
          </section>
        </div>
      </div>

      {review && (review.fest.review_status === "in_review" || review.fest.review_status === "approved") && (
        <section>
          <h2 className="mb-3 text-[16px] font-semibold">{review.fest.review_status === "in_review" ? "Review this fest" : "Review"}</h2>
          <FestCard r={review} onDone={load} />
        </section>
      )}
      <ErrorNote>{act.error}</ErrorNote>
    </div>
  );
}
