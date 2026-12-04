"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, CircleSlash, Loader2, Send } from "lucide-react";
import { api } from "@/lib/api";
import { stamp, type AdminAction, type AdminAnnouncement, type AdminNotice, type AdminShortLink, type AdminSystem, type Paged, type SiteSettings } from "@/lib/admin";
import { Button } from "@/components/ui/Button";
import { ErrorNote, Skeleton } from "@/components/ui/bits";
import { DataTable, Pager, SearchBox, Segmented, Select, Tag, TextButton, Toolbar, Who, usePaged, useAsk } from "./kit";
import type { Initial } from "./AdminLists";

// ─── announcements ───────────────────────────────────────────────────────────

export function AdminAnnouncements({ initial = {} }: { initial?: Initial }) {
  const [q, setQ] = useState("");
  const [fest, setFest] = useState(initial.fest ?? "");
  const list = usePaged<AdminAnnouncement>("/api/admin/announcements", { q, fest });
  const [dialog, ask] = useAsk();
  return (
    <div>
      {dialog}
      <Toolbar>
        <SearchBox value={q} onChange={setQ} placeholder="Search title, text or fest" />
        {fest && <button type="button" onClick={() => setFest("")} className="h-9 rounded-lg bg-tint px-3 text-[13px] font-medium text-tint-ink">Fest: {fest} ✕</button>}
        <Link href="/admin/broadcast" className="lg:ml-auto"><span className="inline-flex h-9 items-center gap-2 rounded-full bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-lift"><Send className="h-4 w-4" /> Send a message from HiveOut</span></Link>
      </Toolbar>
      <ErrorNote>{list.error}</ErrorNote>
      <DataTable
        rows={list.data?.items}
        rowKey={(a) => a.id}
        empty={{ title: "No announcements", body: "Fest teams have not posted any yet." }}
        columns={[
          { label: "Announcement", cell: (a) => <div className="max-w-xl"><p className="font-medium">{a.title}</p><p className="line-clamp-2 text-[13px] text-mute">{a.body}</p></div> },
          { label: "Fest", mobile: true, cell: (a) => <div className="text-[13px]">{a.fest_slug ? <Link href={`/admin/fests/${a.fest_slug}`} className="hover:underline">{a.fest_name}</Link> : "—"}{a.event_title && <p className="text-mute">{a.event_title}</p>}</div> },
          { label: "By", cell: (a) => <Who person={a.author} /> },
          { label: "Email", cell: (a) => a.emailed ? <span className="text-[13px]">{a.emails_sent} sent{a.emails_failed ? `, ${a.emails_failed} failed` : ""}</span> : <span className="text-[13px] text-mute">Not emailed</span> },
          { label: "Posted", mobile: true, cell: (a) => <span className="whitespace-nowrap text-[13px] text-mute">{stamp(a.created_at)}</span> },
        ]}
        actions={(a) => <TextButton danger onClick={() => ask({ title: `Take down "${a.title}"?`, body: "It disappears from the fest page and from everyone's notifications. Emails already sent cannot be called back.", confirm: "Take down", danger: true,
          run: async () => { await api(`/api/admin/announcements/${a.id}`, { method: "DELETE" }); list.replace((x) => x.id === a.id, null); } })}>Take down</TextButton>}
      />
      {list.data && <Pager page={list.page} perPage={list.perPage} total={list.data.total} onPage={list.setPage} />}
    </div>
  );
}

// ─── broadcast ───────────────────────────────────────────────────────────────

type Audience = "everyone" | "students" | "organizers" | "members" | "fest_passes" | "fest_team";
const AUDIENCES: { id: Audience; label: string }[] = [
  { id: "everyone", label: "Everyone (not admins)" },
  { id: "students", label: "Verified students" },
  { id: "members", label: "Members (not organisers)" },
  { id: "organizers", label: "Organisers" },
  { id: "fest_passes", label: "Pass holders of one fest" },
  { id: "fest_team", label: "The team of one fest" },
];

export function AdminBroadcast() {
  const [audience, setAudience] = useState<Audience>("fest_passes");
  const [fest, setFest] = useState("");
  const [fests, setFests] = useState<{ slug: string; name: string }[]>([]);
  const [count, setCount] = useState<number | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [link, setLink] = useState("");
  const [email, setEmail] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState("");
  const [dialog, ask] = useAsk();
  const needsFest = audience === "fest_passes" || audience === "fest_team";

  useEffect(() => {
    api<Paged<{ slug: string; name: string }>>("/api/admin/fests-all?per_page=100").then((d) => setFests(d.items)).catch(() => {});
  }, []);
  useEffect(() => {
    setCount(null);
    if (needsFest && !fest) return;
    const q = new URLSearchParams({ audience, ...(needsFest ? { fest } : {}) });
    api<{ count: number }>(`/api/admin/broadcast/audience?${q}`).then((r) => setCount(r.count)).catch(() => setCount(null));
  }, [audience, fest, needsFest]);

  const valid = title.trim().length >= 2 && body.trim().length >= 2 && (!needsFest || fest) && (count ?? 0) > 0;
  const send = () => ask({
    title: `Send to ${count?.toLocaleString("en-IN")} people?`,
    body: <>It goes under their bell{email ? " and by email to those who allow announcement emails" : ""}. It cannot be taken back.</>,
    confirm: "Send now",
    run: async () => {
      setError(""); setSent("");
      const r = await api<{ sent: number }>("/api/admin/broadcast", { method: "POST", body: { audience, fest: needsFest ? fest : null, title, body, link: link.trim() || null, email } });
      setSent(`Sent to ${r.sent.toLocaleString("en-IN")} people.`);
      setTitle(""); setBody(""); setLink("");
    },
  });

  return (
    <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
      {dialog}
      <section className="card space-y-4 p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block"><span className="mb-1.5 block text-[13px] font-medium">Who gets it</span>
            <select className="field" value={audience} onChange={(e) => setAudience(e.target.value as Audience)}>{AUDIENCES.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select>
          </label>
          {needsFest && (
            <label className="block"><span className="mb-1.5 block text-[13px] font-medium">Fest</span>
              <select className="field" value={fest} onChange={(e) => setFest(e.target.value)}><option value="">Pick a fest</option>{fests.map((f) => <option key={f.slug} value={f.slug}>{f.name}</option>)}</select>
            </label>
          )}
        </div>
        <p className="text-[13px] text-mute">{count === null ? (needsFest && !fest ? "Pick a fest to see how many people this reaches." : "Counting…") : `Reaches ${count.toLocaleString("en-IN")} ${count === 1 ? "person" : "people"}.`}</p>
        <label className="block"><span className="mb-1.5 block text-[13px] font-medium">Title</span><input className="field" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Gates open at 9 tomorrow" /></label>
        <label className="block"><span className="mb-1.5 block text-[13px] font-medium">Message</span><textarea className="field min-h-[120px]" maxLength={500} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Keep it short and clear." /><span className="mt-1 block text-right text-[12px] text-mute">{body.length}/500</span></label>
        <label className="block"><span className="mb-1.5 block text-[13px] font-medium">Link <span className="font-normal text-mute">(optional, a page on the site such as /my-passes)</span></span><input className="field" maxLength={300} value={link} onChange={(e) => setLink(e.target.value)} placeholder="/fests/your-fest" /></label>
        <label className="flex items-center gap-2 text-[14px]"><input type="checkbox" className="h-4 w-4 accent-[#26356f]" checked={email} onChange={(e) => setEmail(e.target.checked)} /> Also send by email (only to people who allow announcement emails)</label>
        <ErrorNote>{error}</ErrorNote>
        {sent && <p className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-[14px] text-emerald-800"><CheckCircle2 className="h-4 w-4" /> {sent}</p>}
        <Button disabled={!valid} onClick={send}><Send className="h-4 w-4" /> Send</Button>
      </section>
      <section className="card h-fit p-6">
        <p className="text-[12px] font-semibold uppercase tracking-wider text-mute">Preview</p>
        <div className="mt-3 flex gap-3 rounded-2xl bg-tint/60 p-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand text-white"><Send className="h-4 w-4" /></div>
          <div className="min-w-0"><p className="font-semibold">{title || "Your title"}</p><p className="mt-0.5 whitespace-pre-line text-[14px] text-mute">{body || "Your message shows here, under each person's bell."}</p></div>
        </div>
        <p className="mt-4 text-[13px] text-mute">Every message is recorded in the admin log with who sent it.</p>
      </section>
    </div>
  );
}

// ─── short links ─────────────────────────────────────────────────────────────

export function AdminShortLinks() {
  const [q, setQ] = useState("");
  const list = usePaged<AdminShortLink>("/api/admin/short-links", { q }, 100);
  const [dialog, ask] = useAsk();
  return (
    <div>
      {dialog}
      <Toolbar><SearchBox value={q} onChange={setQ} placeholder="Search short names" /></Toolbar>
      <ErrorNote>{list.error}</ErrorNote>
      <DataTable
        rows={list.data?.items}
        rowKey={(l) => l.name}
        empty={{ title: "No short links", body: "Fest teams have not claimed any short names." }}
        columns={[
          { label: "Short name", cell: (l) => <span className="font-mono font-medium">/{l.name}</span> },
          { label: "Opens", mobile: true, cell: (l) => l.target_path ? <Link href={l.target_path} className="text-[13px] hover:underline">{l.target_name}</Link> : <span className="text-[13px] text-mute">Missing {l.target_type}</span> },
          { label: "Kind", cell: (l) => <Tag>{l.target_type}</Tag> },
          { label: "Claimed by", cell: (l) => <Who person={l.created_by} /> },
          { label: "Since", cell: (l) => <span className="whitespace-nowrap text-[13px] text-mute">{stamp(l.created_at, false)}</span> },
        ]}
        actions={(l) => <TextButton danger onClick={() => ask({ title: `Release /${l.name}?`, body: "The link stops working and anyone can claim the name again.", confirm: "Release", danger: true,
          run: async () => { await api(`/api/admin/short-links/${l.name}`, { method: "DELETE" }); list.replace((x) => x.name === l.name, null); } })}>Release</TextButton>}
      />
    </div>
  );
}

// ─── the admin log ───────────────────────────────────────────────────────────

const AREAS = [
  { id: "all", label: "Everything" }, { id: "user", label: "People" }, { id: "fest", label: "Fests" }, { id: "event", label: "Events" },
  { id: "pass", label: "Passes" }, { id: "registration", label: "Registrations" }, { id: "payment", label: "Money" },
  { id: "student", label: "Student checks" }, { id: "broadcast", label: "Messages" }, { id: "site", label: "Site settings" },
];

export function AdminAudit({ initial = {} }: { initial?: Initial }) {
  const [q, setQ] = useState("");
  const [area, setArea] = useState("all");
  const list = usePaged<AdminAction>("/api/admin/audit", { q, action: area === "all" ? undefined : area, target_type: initial.target_type, target_id: initial.target_id }, 50);
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div>
      <Toolbar>
        <SearchBox value={q} onChange={setQ} placeholder="Search what happened" />
        <Select label="Area" value={area} onChange={setArea} options={AREAS} />
      </Toolbar>
      <ErrorNote>{list.error}</ErrorNote>
      <DataTable
        rows={list.data?.items}
        rowKey={(a) => a.id}
        onRow={(a) => setOpen(open === a.id ? null : a.id)}
        empty={{ title: "Nothing recorded", body: "Admin actions show up here as they happen." }}
        columns={[
          { label: "What happened", cell: (a) => <div><p>{a.summary}</p>{open === a.id && a.detail && <pre className="mt-2 max-w-xl overflow-x-auto whitespace-pre-wrap rounded-lg bg-wash p-3 text-[12px]">{JSON.stringify(a.detail, null, 2)}</pre>}</div> },
          { label: "Who", mobile: true, cell: (a) => <span className="text-[13px]">{a.admin?.name ?? "HiveOut"}</span> },
          { label: "Kind", cell: (a) => <span className="font-mono text-[12px] text-mute">{a.action}</span> },
          { label: "When", mobile: true, cell: (a) => <span className="whitespace-nowrap text-[13px] text-mute">{stamp(a.created_at)}</span> },
        ]}
      />
      {list.data && <Pager page={list.page} perPage={list.perPage} total={list.data.total} onPage={list.setPage} />}
    </div>
  );
}

// ─── every notice sent ───────────────────────────────────────────────────────

export function AdminNotices() {
  const [q, setQ] = useState("");
  const list = usePaged<AdminNotice>("/api/admin/notices", { q }, 50);
  return (
    <div>
      <Toolbar><SearchBox value={q} onChange={setQ} placeholder="Search a person or a title" /></Toolbar>
      <ErrorNote>{list.error}</ErrorNote>
      <DataTable
        rows={list.data?.items}
        rowKey={(n) => n.id}
        empty={{ title: "No notices yet" }}
        columns={[
          { label: "Notice", cell: (n) => <div className="max-w-xl"><p className="font-medium">{n.title}</p><p className="line-clamp-2 text-[13px] text-mute">{n.body}</p></div> },
          { label: "To", mobile: true, cell: (n) => <Who person={n.user} /> },
          { label: "Kind", cell: (n) => <Tag>{n.kind}</Tag> },
          { label: "Read", cell: (n) => n.read ? <span className="text-[13px] text-mute">Read</span> : <Tag tone="blue">Unread</Tag> },
          { label: "Sent", mobile: true, cell: (n) => <span className="whitespace-nowrap text-[13px] text-mute">{stamp(n.created_at)}</span> },
        ]}
      />
      {list.data && <Pager page={list.page} perPage={list.perPage} total={list.data.total} onPage={list.setPage} />}
    </div>
  );
}

// ─── system and site switches ────────────────────────────────────────────────

function Health({ ok, label, detail }: { ok: boolean; label: string; detail: string }) {
  return (
    <li className="flex items-start gap-3 border-b border-[var(--ws-border)] px-5 py-3.5 last:border-b-0">
      {ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> : <CircleSlash className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />}
      <div><p className="text-[14px] font-medium">{label}</p><p className="text-[13px] text-mute">{detail}</p></div>
    </li>
  );
}

function Toggle({ on, label, help, busy, onChange }: { on: boolean; label: string; help: string; busy: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-[var(--ws-border)] py-4 last:border-b-0">
      <div><p className="text-[14px] font-medium">{label}</p><p className="text-[13px] text-mute">{help}</p></div>
      <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={busy} onClick={() => onChange(!on)}
        className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition disabled:opacity-60 ${on ? "bg-emerald-600" : "bg-amber-500"}`}>
        <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition ${on ? "translate-x-6" : "translate-x-1"}`} />
      </button>
    </div>
  );
}

export function AdminSystem() {
  const [sys, setSys] = useState<AdminSystem | null>(null);
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [banner, setBanner] = useState<SiteSettings["banner"] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  const load = useCallback(() => {
    api<AdminSystem>("/api/admin/system").then(setSys).catch((e) => setError(e instanceof Error ? e.message : "Could not load."));
    api<SiteSettings>("/api/admin/settings").then((s) => { setSettings(s); setBanner(s.banner); }).catch(() => {});
  }, []);
  useEffect(() => { load(); }, [load]);

  const save = async (body: Partial<SiteSettings>, done: string) => {
    setBusy(true); setError(""); setNote("");
    try { const s = await api<SiteSettings>("/api/admin/settings", { method: "PUT", body }); setSettings(s); setBanner(s.banner); setNote(done); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not save."); }
    setBusy(false);
  };
  const runAction = async (path: string, done: (r: Record<string, unknown>) => string) => {
    setBusy(true); setError(""); setNote("");
    try { setNote(done(await api<Record<string, unknown>>(path, { method: "POST" }))); }
    catch (e) { setError(e instanceof Error ? e.message : "That did not work."); }
    setBusy(false);
  };

  if (!sys || !settings || !banner) return error ? <ErrorNote>{error}</ErrorNote> : <Skeleton className="h-96" />;
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <div className="space-y-5">
        <section className="card p-5">
          <h2 className="text-[16px] font-semibold">Pause switches</h2>
          <p className="text-[13px] text-mute">For maintenance or an emergency. Everything already done keeps working.</p>
          <div className="mt-2">
            <Toggle on={settings.signups_open} busy={busy} label="New accounts" help={settings.signups_open ? "Anyone can sign up." : "Paused: sign-up shows a short message. Existing accounts can still sign in."}
              onChange={(v) => save({ signups_open: v }, v ? "New accounts are open." : "New accounts are paused.")} />
            <Toggle on={settings.fest_submissions_open} busy={busy} label="Fest submissions" help={settings.fest_submissions_open ? "Organisers can send fests for review." : "Paused: fests stay saved as drafts."}
              onChange={(v) => save({ fest_submissions_open: v }, v ? "Fest submissions are open." : "Fest submissions are paused.")} />
            <Toggle on={settings.payments_open} busy={busy} label="Online payments" help={settings.payments_open ? "Students and colleges can pay online." : "Paused: no new payments start. Payments under way still finish."}
              onChange={(v) => save({ payments_open: v }, v ? "Online payments are open." : "Online payments are paused.")} />
          </div>
        </section>

        <section className="card space-y-3 p-5">
          <h2 className="text-[16px] font-semibold">Site banner</h2>
          <p className="text-[13px] text-mute">One line shown at the top of every page, for everyone.</p>
          <input className="field" maxLength={200} placeholder="Payments are slow right now; we are on it." value={banner.text} onChange={(e) => setBanner({ ...banner, text: e.target.value })} />
          <input className="field" maxLength={300} placeholder="Link (optional), such as /fests/mood-indigo" value={banner.link} onChange={(e) => setBanner({ ...banner, link: e.target.value })} />
          <Segmented label="Tone" value={banner.tone} onChange={(tone) => setBanner({ ...banner, tone })} options={[{ id: "info", label: "News" }, { id: "warn", label: "Warning" }, { id: "ok", label: "Good news" }]} />
          <div className="flex flex-wrap gap-2 pt-1">
            <Button size="sm" disabled={busy || !banner.text.trim()} onClick={() => save({ banner: { ...banner, on: true } }, "The banner is showing.")}>{settings.banner.on ? "Update banner" : "Show banner"}</Button>
            {settings.banner.on && <Button size="sm" variant="outline" disabled={busy} onClick={() => save({ banner: { ...banner, on: false } }, "The banner is hidden.")}>Hide banner</Button>}
          </div>
          {settings.banner.on && <p className="text-[13px] text-emerald-700">Showing now.</p>}
        </section>
      </div>

      <div className="space-y-5">
        <section className="card overflow-hidden">
          <div className="flex h-12 items-center border-b border-[var(--ws-border)] px-5"><h2 className="text-[14px] font-semibold">Connections</h2></div>
          <ul>
            <Health ok={sys.mail.configured} label="Email" detail={sys.mail.configured ? `Sending from ${sys.mail.from}` : "Not set up: notices only show on the site. Add BREVO_API_KEY and MAIL_FROM_EMAIL."} />
            <Health ok={sys.payments.configured} label="Online payments" detail={sys.payments.configured ? `Cashfree, ${sys.payments.mode} mode` : "Not set up: paid registrations are confirmed without payment. Add the Cashfree keys."} />
            <Health ok={sys.google_sign_in} label="Google sign-in" detail={sys.google_sign_in ? "On" : "Not set up (GOOGLE_CLIENT_ID)."} />
            <Health ok={sys.reminders.running} label="Day-before reminders" detail={sys.reminders.running ? `Checked every ${sys.reminders.every_minutes} minutes` : "Not running on this server (REMINDERS=off)."} />
            <Health ok label="Database" detail={`${sys.database.engine}, schema version ${sys.database.revision ?? "unknown"} · ${sys.environment}`} />
            <Health ok label="Notices" detail={`${sys.notices.last_day.toLocaleString("en-IN")} in the last day, ${sys.notices.total.toLocaleString("en-IN")} in all`} />
          </ul>
        </section>
        <section className="card space-y-3 p-5">
          <h2 className="text-[16px] font-semibold">Tools</h2>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" disabled={busy} onClick={() => runAction("/api/admin/system/test-email", (r) => `Test email sent to ${r.sent_to}.`)}>Send me a test email</Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => runAction("/api/admin/system/run-reminders", (r) => `Reminders sent for ${r.events} event(s) to ${r.people} people.`)}>Send due reminders now</Button>
          </div>
          {busy && <p className="flex items-center gap-2 text-[13px] text-mute"><Loader2 className="h-4 w-4 animate-spin" /> Working…</p>}
        </section>
        <ErrorNote>{error}</ErrorNote>
        {note && <p className="rounded-xl bg-emerald-50 px-4 py-3 text-[14px] text-emerald-800">{note}</p>}
      </div>
    </div>
  );
}
