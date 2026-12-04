"use client";

import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api";
import { eventDay, rupee, stamp, type AdminContingent, type AdminEventRow, type AdminPass, type AdminPayment, type AdminRegistration } from "@/lib/admin";
import { ErrorNote } from "@/components/ui/bits";
import { DataTable, Pager, SearchBox, Segmented, Tag, TextButton, Toolbar, Who, usePaged, useAsk } from "./kit";
import { useAction } from "./shared";

export type Initial = Record<string, string | undefined>;

const FestFilter = ({ fest, onClear }: { fest: string; onClear: () => void }) => (
  <span className="inline-flex h-9 items-center gap-2 rounded-lg bg-tint px-3 text-[13px] font-medium text-tint-ink">
    Fest: {fest} <button type="button" onClick={onClear} aria-label="Show every fest" className="text-tint-ink/70 hover:text-tint-ink">✕</button>
  </span>
);

// ─── events ──────────────────────────────────────────────────────────────────

export function AdminEvents({ initial = {} }: { initial?: Initial }) {
  const [q, setQ] = useState("");
  const [type, setType] = useState<"all" | "fest" | "city">((initial.type as "fest" | "city") ?? "all");
  const [state, setState] = useState<string>(initial.state ?? "upcoming");
  const [fest, setFest] = useState(initial.fest ?? "");
  const list = usePaged<AdminEventRow>("/api/admin/events-all", { q, type, state, fest });
  const [dialog, ask] = useAsk(list.reload);
  const act = useAction(list.reload);

  return (
    <div>
      {dialog}
      <Toolbar>
        <SearchBox value={q} onChange={setQ} placeholder="Search event, fest or venue" />
        <Segmented label="When" value={state} onChange={setState} options={[
          { id: "upcoming", label: "Upcoming" }, { id: "past", label: "Past" }, { id: "cancelled", label: "Cancelled" },
          { id: "pending", label: "Awaiting approval" }, { id: "rejected", label: "Turned down" }, { id: "all", label: "All" },
        ]} />
        <Segmented label="Kind" value={type} onChange={setType} options={[{ id: "all", label: "Any kind" }, { id: "fest", label: "Fest" }, { id: "city", label: "City" }]} />
        {fest && <FestFilter fest={fest} onClear={() => setFest("")} />}
      </Toolbar>
      <ErrorNote>{list.error || act.error}</ErrorNote>
      <DataTable
        rows={list.data?.items}
        rowKey={(e) => e.id}
        empty={{ title: "No events", body: "Nothing matches these filters." }}
        columns={[
          { label: "Event", cell: (e) => <div><Link href={`/events/${e.id}`} className="font-medium hover:underline">{e.title}</Link><p className="text-[13px] text-mute">{e.type === "fest" ? (e.fest_name ?? "Fest event") : (e.organizer ? `City event · ${e.organizer.name}` : "City event")}</p></div> },
          { label: "When", mobile: true, cell: (e) => <span className="whitespace-nowrap text-[13px]">{eventDay(e.date)}{e.time ? `, ${e.time}` : ""}</span> },
          { label: "Where", cell: (e) => <span className="text-[13px]">{e.location ?? "—"}</span> },
          { label: "State", mobile: true, cell: (e) => e.cancelled ? <Tag tone="red">Cancelled</Tag> : e.status === "pending" ? <Tag tone="amber">Awaiting approval</Tag> : e.status === "rejected" ? <Tag tone="red">Turned down</Tag> : <Tag tone="green">On</Tag> },
          { label: "Registered", className: "text-right tabular-nums", cell: (e) => e.requires_registration ? `${e.registrations}${e.limit ? ` / ${e.limit}` : ""}` : "Walk-in" },
          { label: "Price", className: "text-right tabular-nums", cell: (e) => e.is_paid ? rupee(e.price) : "Free" },
        ]}
        actions={(e) => (
          <>
            {e.status === "pending" && <>
              <TextButton disabled={act.busy} onClick={() => act.run(() => api(`/api/admin/events/${e.id}/approve`, { method: "POST" }))}>Approve</TextButton>
              <TextButton danger onClick={() => ask({ title: `Turn down ${e.title}?`, confirm: "Turn down", danger: true, input: { label: "Reason the organiser will see", min: 3, max: 500, type: "textarea" },
                run: (reason) => api(`/api/admin/events/${e.id}/reject`, { method: "POST", body: { reason } }) })}>Turn down</TextButton>
            </>}
            {e.cancelled ? (
              <TextButton onClick={() => ask({ title: `Bring back ${e.title}?`, body: "Everyone registered is told it is back on. Anyone who was refunded must pay again to keep their seat.", confirm: "Bring back",
                run: () => api(`/api/admin/events/${e.id}/restore`, { method: "POST" }) })}>Bring back</TextButton>
            ) : e.status !== "pending" && (
              <TextButton danger onClick={() => ask({ title: `Cancel ${e.title}?`, body: "Everyone registered is told and refunded in full. The event stays listed, marked cancelled.", confirm: "Cancel event", danger: true,
                input: { label: "Reason shown to everyone registered", min: 3, max: 500, type: "textarea" },
                run: (reason) => api(`/api/admin/events/${e.id}/cancel`, { method: "POST", body: { reason } }) })}>Cancel</TextButton>
            )}
            {e.registrations === 0 && <TextButton danger onClick={() => ask({ title: `Delete ${e.title}?`, body: "Nobody has registered, so it is removed for good.", confirm: "Delete", danger: true,
              run: () => api(`/api/admin/events/${e.id}`, { method: "DELETE" }) })}>Delete</TextButton>}
          </>
        )}
      />
      {list.data && <Pager page={list.page} perPage={list.perPage} total={list.data.total} onPage={list.setPage} />}
    </div>
  );
}

// ─── passes ──────────────────────────────────────────────────────────────────

export function AdminPasses({ initial = {} }: { initial?: Initial }) {
  const [q, setQ] = useState("");
  const [state, setState] = useState<string>(initial.state ?? "all");
  const [fest, setFest] = useState(initial.fest ?? "");
  const list = usePaged<AdminPass>("/api/admin/passes", { q, state, fest });
  const [dialog, ask] = useAsk();

  return (
    <div>
      {dialog}
      <Toolbar>
        <SearchBox value={q} onChange={setQ} placeholder="Search name, email or QR code" />
        <Segmented label="Pass state" value={state} onChange={setState} options={[{ id: "all", label: "All" }, { id: "checked_in", label: "Scanned in" }, { id: "not_checked_in", label: "Not scanned" }, { id: "blocked", label: "Blocked" }]} />
        {fest && <FestFilter fest={fest} onClear={() => setFest("")} />}
      </Toolbar>
      <ErrorNote>{list.error}</ErrorNote>
      <DataTable
        rows={list.data?.items}
        rowKey={(p) => p.id}
        empty={{ title: "No passes", body: "Nothing matches these filters." }}
        columns={[
          { label: "Holder", cell: (p) => <Who person={p.user} /> },
          { label: "Fest", mobile: true, cell: (p) => p.fest_slug ? <Link href={`/admin/fests/${p.fest_slug}`} className="text-[13px] hover:underline">{p.fest_name}</Link> : "—" },
          { label: "State", mobile: true, cell: (p) => <div className="flex flex-wrap gap-1.5">{p.status === "blocked" ? <Tag tone="red">Blocked</Tag> : <Tag tone="green">Valid</Tag>}{p.checked_in && <Tag tone="blue">Scanned {stamp(p.checked_in_at)}</Tag>}</div> },
          { label: "Events", className: "text-right tabular-nums", cell: (p) => p.registrations },
          { label: "Issued", cell: (p) => <span className="whitespace-nowrap text-[13px] text-mute">{stamp(p.created_at)}</span> },
        ]}
        actions={(p) => (
          <>
            {p.checked_in && <TextButton onClick={() => ask({ title: "Clear this gate scan?", body: "Use this when a pass was scanned by mistake. It can then be scanned in again.", confirm: "Clear scan",
              run: async () => list.replace((r) => r.id === p.id, await api<AdminPass>(`/api/admin/passes/${p.id}/undo-check-in`, { method: "POST" })) })}>Clear scan</TextButton>}
            {p.status === "blocked" ? (
              <TextButton onClick={() => ask({ title: "Let this pass work again?", confirm: "Unblock",
                run: async () => list.replace((r) => r.id === p.id, await api<AdminPass>(`/api/admin/passes/${p.id}/block`, { method: "POST", body: { blocked: false } })) })}>Unblock</TextButton>
            ) : (
              <TextButton danger onClick={() => ask({ title: `Block ${p.user?.name ?? "this"}'s pass?`, body: "It stops working at the gate straight away. They are told.", confirm: "Block", danger: true,
                input: { label: "Reason they will see", max: 300, optional: true },
                run: async (reason) => list.replace((r) => r.id === p.id, await api<AdminPass>(`/api/admin/passes/${p.id}/block`, { method: "POST", body: { blocked: true, reason: reason || null } })) })}>Block</TextButton>
            )}
          </>
        )}
      />
      {list.data && <Pager page={list.page} perPage={list.perPage} total={list.data.total} onPage={list.setPage} />}
    </div>
  );
}

// ─── registrations ───────────────────────────────────────────────────────────

export function AdminRegistrations({ initial = {} }: { initial?: Initial }) {
  const [q, setQ] = useState("");
  const [state, setState] = useState<string>(initial.state ?? "all");
  const [fest, setFest] = useState(initial.fest ?? "");
  const list = usePaged<AdminRegistration>("/api/admin/registrations", { q, state, fest, event_id: initial.event_id });
  const [dialog, ask] = useAsk(list.reload);

  const swap = async (r: AdminRegistration, path: string, body?: unknown) =>
    list.replace((x) => x.id === r.id, await api<AdminRegistration>(`/api/admin/registrations/${r.id}/${path}`, { method: "POST", body }));

  return (
    <div>
      {dialog}
      <Toolbar>
        <SearchBox value={q} onChange={setQ} placeholder="Search person or event" />
        <Segmented label="State" value={state} onChange={setState} options={[
          { id: "all", label: "All" }, { id: "pending", label: "Waiting for approval" }, { id: "approved", label: "Approved" },
          { id: "awaiting_payment", label: "Not paid yet" }, { id: "paid", label: "Paid" }, { id: "rejected", label: "Turned down" },
        ]} />
        {fest && <FestFilter fest={fest} onClear={() => setFest("")} />}
      </Toolbar>
      <ErrorNote>{list.error}</ErrorNote>
      <DataTable
        rows={list.data?.items}
        rowKey={(r) => r.id}
        empty={{ title: "No registrations", body: "Nothing matches these filters." }}
        columns={[
          { label: "Person", cell: (r) => <Who person={r.user} /> },
          { label: "Event", mobile: true, cell: (r) => <div className="text-[13px]"><Link href={`/events/${r.event_id}`} className="font-medium hover:underline">{r.event_title}</Link><p className="text-mute">{r.fest_name}{r.team ? ` · team ${r.team}` : ""}</p></div> },
          { label: "Approval", mobile: true, cell: (r) => <Tag tone={r.approval_status === "approved" ? "green" : r.approval_status === "pending" ? "amber" : "red"}>{r.approval_status === "pending" ? "Waiting" : r.approval_status === "approved" ? "Approved" : "Turned down"}</Tag> },
          { label: "Payment", cell: (r) => r.payment_status === "paid" ? <Tag tone="green">Paid{r.amount_due ? ` ${rupee(r.amount_due)}` : ""}</Tag> : r.awaiting_payment ? <Tag tone="amber">Owes {rupee(r.amount_due)}</Tag> : <span className="text-[13px] text-mute">Free</span> },
          { label: "Registered", cell: (r) => <span className="whitespace-nowrap text-[13px] text-mute">{stamp(r.created_at)}</span> },
        ]}
        actions={(r) => (
          <>
            {r.approval_status !== "approved" && <TextButton onClick={() => swap(r, "decide", { approve: true })}>Approve</TextButton>}
            {r.approval_status === "pending" && <TextButton danger onClick={() => swap(r, "decide", { approve: false })}>Turn down</TextButton>}
            {r.awaiting_payment && <TextButton onClick={() => ask({ title: "Record a payment made outside HiveOut?", body: `Use this when ${r.user?.name ?? "they"} paid ${rupee(r.amount_due)} in cash or by bank transfer. Their seat is confirmed.`, confirm: "Mark paid",
              run: () => swap(r, "mark-paid") })}>Mark paid</TextButton>}
            <TextButton danger onClick={() => ask({ title: `Take ${r.user?.name ?? "them"} off ${r.event_title}?`, body: "They are told why. The next person waiting gets the seat.", confirm: "Remove", danger: true,
              input: { label: "Reason they will see", min: 3, max: 200 }, check: { label: "Refund what they paid online", initial: true },
              run: (reason, refund) => api(`/api/admin/registrations/${r.id}/remove`, { method: "POST", body: { reason, refund } }) })}>Remove</TextButton>
          </>
        )}
      />
      {list.data && <Pager page={list.page} perPage={list.perPage} total={list.data.total} onPage={list.setPage} />}
    </div>
  );
}

// ─── payments ────────────────────────────────────────────────────────────────

const PAY_TONE: Record<string, "green" | "amber" | "red" | "neutral"> = { paid: "green", created: "amber", failed: "red", expired: "neutral" };
const PAY_LABEL: Record<string, string> = { paid: "Paid", created: "Started", failed: "Failed", expired: "Expired" };

export function AdminPayments({ initial = {} }: { initial?: Initial }) {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<string>(initial.status ?? "all");
  const [fest, setFest] = useState(initial.fest ?? "");
  const list = usePaged<AdminPayment>("/api/admin/payments", { q, status, fest });
  const [dialog, ask] = useAsk();
  const [error, setError] = useState("");
  const summary = list.data?.summary as { collected: number; refunded: number; failed_refunds: number; gateway: boolean } | undefined;

  const refresh = async (p: AdminPayment) => {
    setError("");
    try { list.replace((x) => x.id === p.id, await api<AdminPayment>(`/api/admin/payments/${p.id}/refresh`, { method: "POST" })); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not check this payment."); }
  };

  return (
    <div>
      {dialog}
      {summary && (
        <div className="card mb-4 grid grid-cols-2 gap-1 p-2 sm:grid-cols-4">
          <div className="p-3"><p className="text-[12px] text-mute">Money kept</p><p className="text-[20px] font-semibold tabular-nums">{rupee(summary.collected)}</p></div>
          <div className="p-3"><p className="text-[12px] text-mute">Refunded</p><p className="text-[20px] font-semibold tabular-nums">{rupee(summary.refunded)}</p></div>
          <button type="button" onClick={() => setStatus("refund_failed")} className="rounded-lg p-3 text-left hover:bg-wash"><p className="text-[12px] text-mute">Failed refunds</p><p className={`text-[20px] font-semibold tabular-nums ${summary.failed_refunds ? "text-red-700" : ""}`}>{summary.failed_refunds}</p></button>
          <div className="p-3"><p className="text-[12px] text-mute">Payment service</p><p className="text-[15px] font-semibold">{summary.gateway ? "Connected" : "Not connected (payments are simulated)"}</p></div>
        </div>
      )}
      <Toolbar>
        <SearchBox value={q} onChange={setQ} placeholder="Search person, order id or what it was for" />
        <Segmented label="Status" value={status} onChange={setStatus} options={[
          { id: "all", label: "All" }, { id: "paid", label: "Paid" }, { id: "created", label: "Started" }, { id: "failed", label: "Failed" },
          { id: "expired", label: "Expired" }, { id: "refunded", label: "Refunded" }, { id: "refund_failed", label: "Refund failed" },
        ]} />
        {fest && <FestFilter fest={fest} onClear={() => setFest("")} />}
      </Toolbar>
      <ErrorNote>{list.error || error}</ErrorNote>
      <DataTable
        rows={list.data?.items}
        rowKey={(p) => p.id}
        empty={{ title: "No payments", body: "Nothing matches these filters." }}
        columns={[
          { label: "Payment", cell: (p) => <div className="min-w-0"><p className="font-medium">{p.description ?? p.purpose}</p><p className="font-mono text-[12px] text-mute">{p.order_id}</p></div> },
          { label: "Payer", cell: (p) => <Who person={p.user} sub={p.fest_name ?? undefined} /> },
          { label: "Amount", mobile: true, className: "text-right tabular-nums", cell: (p) => <div><p className="font-semibold">{rupee(p.amount)}</p>{p.refunded > 0 && <p className="text-[12px] text-mute">−{rupee(p.refunded)} refunded</p>}</div> },
          { label: "Status", mobile: true, cell: (p) => <div className="flex flex-wrap gap-1.5"><Tag tone={PAY_TONE[p.status] ?? "neutral"}>{PAY_LABEL[p.status] ?? p.status}</Tag>{p.refunds.some((r) => r.status === "failed") && <Tag tone="red">Refund failed</Tag>}{p.refunds.some((r) => r.status === "pending") && <Tag tone="amber">Refund on its way</Tag>}</div> },
          { label: "When", cell: (p) => <span className="whitespace-nowrap text-[13px] text-mute">{stamp(p.paid_at ?? p.created_at)}{p.method ? ` · ${p.method}` : ""}</span> },
        ]}
        actions={(p) => (
          <>
            <TextButton onClick={() => refresh(p)}>Check status</TextButton>
            {p.status === "paid" && p.refundable >= 1 && (
              <TextButton danger onClick={() => ask({
                title: `Refund order ${p.order_id}?`, body: `Up to ${rupee(p.refundable)} can go back to ${p.user?.name ?? "the payer"}. Leave the amount empty to refund all of it.`, confirm: "Send refund", danger: true,
                input: { label: "Reason (shown on the refund)", min: 3, max: 200 },
                extra: { label: "Amount in rupees", placeholder: `All of it: ${p.refundable}`, type: "number" },
                run: async (reason, _c, amount) => {
                  const body = { reason, amount: amount ? Number(amount) : null };
                  list.replace((x) => x.id === p.id, await api<AdminPayment>(`/api/admin/payments/${p.id}/refund`, { method: "POST", body }));
                },
              })}>Refund</TextButton>
            )}
          </>
        )}
      />
      {list.data && <Pager page={list.page} perPage={list.perPage} total={list.data.total} onPage={list.setPage} />}
    </div>
  );
}

// ─── visiting colleges ───────────────────────────────────────────────────────

export function AdminContingents({ initial = {} }: { initial?: Initial }) {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<string>(initial.status ?? "all");
  const [fest, setFest] = useState(initial.fest ?? "");
  const list = usePaged<AdminContingent>("/api/admin/contingents", { q, status, fest });
  return (
    <div>
      <Toolbar>
        <SearchBox value={q} onChange={setQ} placeholder="Search college, name or code" />
        <Segmented label="Status" value={status} onChange={setStatus} options={[{ id: "all", label: "All" }, { id: "pending", label: "Waiting" }, { id: "approved", label: "Approved" }, { id: "rejected", label: "Turned down" }, { id: "withdrawn", label: "Withdrawn" }]} />
        {fest && <FestFilter fest={fest} onClear={() => setFest("")} />}
      </Toolbar>
      <ErrorNote>{list.error}</ErrorNote>
      <DataTable
        rows={list.data?.items}
        rowKey={(c) => c.id}
        empty={{ title: "No visiting colleges", body: "Nothing matches these filters." }}
        columns={[
          { label: "College", cell: (c) => <div><p className="font-medium">{c.college_name}</p><p className="text-[13px] text-mute">{[c.name, c.code].filter(Boolean).join(" · ") || "No name yet"}</p></div> },
          { label: "Fest", mobile: true, cell: (c) => c.fest_slug ? <Link href={`/admin/fests/${c.fest_slug}`} className="text-[13px] hover:underline">{c.fest_name}</Link> : "—" },
          { label: "Leader", cell: (c) => <Who person={c.leader} /> },
          { label: "Status", mobile: true, cell: (c) => <Tag tone={c.status === "approved" ? "green" : c.status === "pending" ? "amber" : c.status === "rejected" ? "red" : "neutral"}>{c.status}</Tag> },
          { label: "People", className: "text-right tabular-nums", cell: (c) => c.members },
          { label: "Applied", cell: (c) => <span className="whitespace-nowrap text-[13px] text-mute">{stamp(c.created_at, false)}</span> },
        ]}
        actions={(c) => c.fest_slug ? <Link href={`/dashboard/fests/${c.fest_slug}#colleges`} className="rounded-lg px-2.5 py-1.5 text-[13px] font-semibold hover:bg-wash">Manage</Link> : null}
      />
      {list.data && <Pager page={list.page} perPage={list.perPage} total={list.data.total} onPage={list.setPage} />}
    </div>
  );
}
