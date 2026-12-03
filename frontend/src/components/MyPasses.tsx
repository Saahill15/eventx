"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { QRCodeSVG } from "qrcode.react";
import { ArrowRight, ArrowUpRight, Award, CalendarDays, Expand, MapPin, Receipt, Sun, X } from "lucide-react";
import { api } from "@/lib/api";
import type { Certificate, CityPass, Fest, FestEvent, FestPass, PaymentRow, Registration } from "@/lib/types";
import { formatDay, formatTime, inr } from "@/lib/format";
import { stockPhoto } from "@/lib/stock";
import { ErrorNote, Pill, Skeleton } from "./ui/bits";
import { PosterArt, SafeImg } from "./Poster";
import { PayNow } from "./PayNow";

const tone = { approved: "green", pending: "amber", rejected: "red" } as const;
const word = { approved: "Confirmed", pending: "Waiting", rejected: "Not approved" } as const;

function useEvent(id: number) {
  const [event, setEvent] = useState<FestEvent | null>(null);
  useEffect(() => { api<FestEvent>(`/api/events/${id}`).then(setEvent).catch(() => {}); }, [id]);
  return event;
}

const whenOf = (e: FestEvent) => `${formatDay(e.date)}${e.time ? ` · ${formatTime(e.time)}` : ""}`;

/** The QR code filling a white screen, for showing at the gate. */
export function GateQr({ value, title, onClose }: { value: string; title: string; onClose: () => void }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  // On document.body, so no card's transform or the top bar can box it in
  return createPortal(
    <motion.div role="dialog" aria-modal="true" aria-label={`${title} pass QR code`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-[200] flex flex-col items-center justify-center gap-6 bg-white p-6 text-center">
      <button onClick={onClose} aria-label="Close" className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full bg-wash text-ink transition hover:bg-line"><X className="h-5 w-5" /></button>
      <p className="font-display text-3xl font-semibold text-ink">{title}</p>
      <motion.div initial={{ scale: 0.92 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 260, damping: 22 }} className="rounded-3xl bg-white p-4 ring-1 ring-line">
        <QRCodeSVG value={value} size={320} className="h-auto w-[min(78vw,320px)]" aria-label="Pass QR code" />
      </motion.div>
      <p className="flex items-center gap-2 text-mute"><Sun className="h-4 w-4" />Turn your screen brightness up</p>
    </motion.div>,
    document.body,
  );
}

function RegistrationRow({ reg }: { reg: Registration }) {
  const event = useEvent(reg.event_id);
  const due = reg.awaiting_payment && reg.approval_status !== "rejected";
  return (
    <li>
      <Link href={`/events/${reg.event_id}`} className="group flex items-center gap-4 rounded-2xl p-2 pr-3 transition hover:bg-fog">
        <span className="block h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-tint">{event && <PosterArt id={event.id} title={event.title} image={event.image_url} category={event.category} />}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold text-ink group-hover:text-brand">{event?.title ?? "Event"}</span>
          {event && <span className="block truncate text-sm text-mute">{[whenOf(event), event.location].filter(Boolean).join(" · ")}</span>}
        </span>
        {due ? <Pill tone="amber">Pay {inr(reg.amount_due ?? 0)}</Pill> : <Pill tone={tone[reg.approval_status]}>{word[reg.approval_status]}</Pill>}
      </Link>
    </li>
  );
}

/** A fest pass as a wide ticket: the fest's picture on the left, the QR stub on the right, your events underneath. */
function FestTicket({ pass, regs }: { pass: FestPass; regs: Registration[] }) {
  const [fest, setFest] = useState<Fest | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => { if (pass.fest_slug) api<Fest>(`/api/fests/${encodeURIComponent(pass.fest_slug)}`).then(setFest).catch(() => {}); }, [pass.fest_slug]);
  const blocked = pass.status !== "approved";
  const name = pass.fest_name ?? "Fest";
  const dates = fest?.start_date ? (fest.end_date && fest.end_date !== fest.start_date ? `${formatDay(fest.start_date)} – ${formatDay(fest.end_date)}` : formatDay(fest.start_date)) : fest?.dates_tba ? "Dates coming soon" : null;

  return (
    <article className="grid grid-cols-1 overflow-hidden rounded-[1.75rem] bg-white shadow-[var(--shadow-card)] ring-1 ring-line md:grid-cols-[minmax(0,1fr)_17rem]">
      {/* The fest */}
      <div className="relative min-h-60 overflow-hidden bg-brand sm:min-h-72">
        <SafeImg src={fest?.banner_url} fallback={stockPhoto("Fest", 1400, pass.fest_id)} className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink/95 via-ink/45 to-ink/10" />
        <div className="absolute left-5 top-5"><span className="rounded-full bg-white px-3 py-1 text-xs font-bold uppercase tracking-wide text-brand">Fest pass</span></div>
        <div className="absolute inset-x-0 bottom-0 p-5 text-white sm:p-7">
          <Link href={pass.fest_slug ? `/fests/${pass.fest_slug}` : "/fests"} className="group inline-flex items-start gap-2">
            <h3 className="text-balance font-display text-3xl font-semibold leading-[1.02] sm:text-[2.5rem]">{name}</h3>
            <ArrowUpRight className="mt-1 h-6 w-6 shrink-0 text-white/60 transition group-hover:text-white" />
          </Link>
          <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[15px] text-white/85">
            {dates && <span className="flex items-center gap-1.5"><CalendarDays className="h-4 w-4" />{dates}</span>}
            {fest?.campus_address && <span className="flex min-w-0 items-center gap-1.5"><MapPin className="h-4 w-4 shrink-0" /><span className="truncate">{fest.campus_address}</span></span>}
          </p>
        </div>
      </div>

      {/* The stub you show at the gate */}
      <div className="relative flex flex-col items-center justify-center gap-4 border-t-2 border-dashed border-line p-6 md:col-start-2 md:row-span-2 md:row-start-1 md:border-l-2 md:border-t-0">
        <span aria-hidden className="absolute -left-3 -top-3 h-6 w-6 rounded-full bg-fog" />
        <span aria-hidden className="absolute -right-3 -top-3 h-6 w-6 rounded-full bg-fog md:-bottom-3 md:-left-3 md:right-auto md:top-auto" />
        <Pill tone={blocked ? "red" : pass.checked_in ? "neutral" : "green"}>{blocked ? "Blocked" : pass.checked_in ? "Used at the gate" : "Valid for entry"}</Pill>
        <button onClick={() => setOpen(true)} disabled={blocked} aria-label="Show the QR code full screen"
          className={`group relative rounded-2xl bg-white p-3 ring-1 ring-line transition ${blocked ? "opacity-40" : "hover:ring-brand"}`}>
          <QRCodeSVG value={pass.qr_code} size={176} aria-label="Pass QR code" />
          {!blocked && <span className="absolute -bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full bg-brand px-3 py-1.5 text-xs font-semibold text-white shadow-[var(--shadow-glow)]"><Expand className="h-3.5 w-3.5" />Tap to enlarge</span>}
        </button>
        <p className="mt-2 max-w-[14rem] text-center text-sm text-mute">{blocked ? "This pass cannot be used. Contact the fest team." : "Show this at the gate."}</p>
      </div>

      {/* Your events at this fest */}
      <div className="p-4 sm:p-5 md:col-start-1">
        <p className="px-2 pb-2 text-sm font-semibold text-ink">Your events here</p>
        {regs.length === 0 ? (
          <p className="flex flex-wrap items-center gap-x-2 px-2 pb-2 text-sm text-mute">None yet.{pass.fest_slug && <Link href={`/fests/${pass.fest_slug}`} className="inline-flex items-center gap-1 font-semibold text-brand hover:underline">Browse the line-up <ArrowRight className="h-3.5 w-3.5" /></Link>}</p>
        ) : <ul className="space-y-1">{regs.map((r) => <RegistrationRow key={r.id} reg={r} />)}</ul>}
      </div>

      <AnimatePresence>{open && <GateQr value={pass.qr_code} title={name} onClose={() => setOpen(false)} />}</AnimatePresence>
    </article>
  );
}

function CityTicket({ pass }: { pass: CityPass }) {
  const event = useEvent(pass.event_id);
  const free = pass.payment_status === "free";
  return (
    <Link href={`/events/${pass.event_id}`} className="group flex overflow-hidden rounded-[1.5rem] bg-white shadow-[var(--shadow-card)] ring-1 ring-line transition hover:shadow-[var(--shadow-pop)]">
      <span className="relative block w-32 shrink-0 overflow-hidden bg-brand sm:w-40">
        {event && <span className="absolute inset-0 transition duration-500 group-hover:scale-105"><PosterArt id={event.id} title={event.title} image={event.image_url} category={event.category} /></span>}
      </span>
      <span className="flex min-w-0 flex-1 flex-col justify-between gap-3 border-l-2 border-dashed border-line p-5">
        <span className="block min-w-0">
          <span className="block text-xs font-bold uppercase tracking-wide text-brand">Event pass</span>
          <span className="mt-1 block truncate font-display text-xl font-semibold text-ink">{event?.title ?? "Event"}</span>
          {event && <span className="block truncate text-sm text-mute">{[whenOf(event), event.location].filter(Boolean).join(" · ")}</span>}
        </span>
        <span className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm text-mute">Code <span className="font-mono font-semibold text-ink">{pass.pass_code}</span></span>
          <Pill tone={free ? "green" : "amber"}>{free ? "Free" : pass.payment_status}</Pill>
        </span>
      </span>
    </Link>
  );
}

function PayRow({ reg }: { reg: Registration }) {
  const event = useEvent(reg.event_id);
  return (
    <div className="grid items-center gap-4 rounded-[1.5rem] bg-brand p-5 text-white shadow-[var(--shadow-glow)] sm:grid-cols-[auto_1fr_auto] sm:p-6">
      <span className="hidden h-16 w-16 overflow-hidden rounded-xl sm:block">{event && <PosterArt id={event.id} title={event.title} image={event.image_url} category={event.category} />}</span>
      <div className="min-w-0">
        <p className="font-display text-xl font-semibold">Pay to confirm your seat{event ? `: ${event.title}` : ""}</p>
        <p className="mt-1 text-sm text-white/75">Your seat is held for a short while. If the payment does not arrive, it goes back.</p>
      </div>
      <div className="rounded-2xl bg-white p-3 text-ink sm:w-64"><PayNow endpoint={`/api/payments/registrations/${reg.id}/checkout`} amount={reg.amount_due ?? 0} holdUntil={reg.hold_expires_at} compact /></div>
    </div>
  );
}

function Head({ id, title, sub }: { id: string; title: string; sub?: string }) {
  return (
    <div className="mb-5">
      <h2 id={id} className="font-display text-[1.75rem] font-semibold leading-tight text-ink sm:text-[2.25rem]">{title}</h2>
      {sub && <p className="mt-1 text-mute">{sub}</p>}
    </div>
  );
}

function MyCertificates({ items }: { items: Certificate[] }) {
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="certs-h" className="mt-16 scroll-mt-24" id="certificates">
      <Head id="certs-h" title="Certificates" sub="Open one to print it or share its link." />
      <ul className="grid gap-4 md:grid-cols-2">{items.map((c) => (
        <li key={c.id}>
          <Link href={`/certificates/${c.code}`} className={`group relative flex h-full items-start gap-4 overflow-hidden rounded-[1.5rem] bg-gradient-to-br from-brand to-brand-deep p-6 text-white transition hover:shadow-[var(--shadow-glow)] ${c.revoked ? "opacity-60" : ""}`}>
            <Award aria-hidden className="absolute -right-6 -top-6 h-36 w-36 text-white/[0.07]" />
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/12 ring-1 ring-white/20"><Award className="h-6 w-6" /></span>
            <span className="relative min-w-0 flex-1">
              {c.award_text && <span className="block text-sm font-semibold text-brand-soft">{c.award_text}</span>}
              <span className="block font-display text-xl font-semibold leading-snug">{c.title}</span>
              <span className="mt-1 block truncate text-sm text-white/70">{c.event_title ? `${c.event_title} · ` : ""}{c.fest_name}</span>
              <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold">{c.revoked ? "Withdrawn" : "View and print"} {!c.revoked && <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />}</span>
            </span>
          </Link>
        </li>
      ))}</ul>
    </section>
  );
}

function MyPayments({ items }: { items: PaymentRow[] }) {
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="pay-h" className="mt-16 scroll-mt-24" id="payments">
      <Head id="pay-h" title="Payments" />
      <ul className="divide-y divide-line overflow-hidden rounded-[1.5rem] bg-white ring-1 ring-line">{items.map((p) => (
        <li key={p.id} className="flex items-center gap-4 p-4 sm:p-5">
          <span className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-full bg-tint text-brand sm:flex"><Receipt className="h-5 w-5" /></span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-ink">{p.event_title ?? p.description ?? "Payment"}</p>
            <p className="text-sm text-mute">{p.paid_at ? formatDay(p.paid_at.slice(0, 10)) : ""}{p.method ? ` · ${p.method.toUpperCase()}` : ""}</p>
            {p.refunds.filter((r) => r.status !== "failed").map((r) => <p key={r.id} className="text-sm text-emerald-700">Refund of {inr(r.amount)} {r.status === "done" ? "sent" : "on its way"}</p>)}
          </div>
          <p className="font-display text-lg font-semibold text-ink">{inr(p.amount)}</p>
        </li>
      ))}</ul>
    </section>
  );
}

function Empty() {
  return (
    <div className="relative overflow-hidden rounded-[1.75rem] bg-ink text-white">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={stockPhoto("Music", 1600)} alt="" referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full object-cover opacity-50" />
      <div className="absolute inset-0 bg-gradient-to-r from-ink via-ink/70 to-ink/20" />
      <div className="relative max-w-lg p-8 sm:p-12">
        <p className="font-display text-4xl font-semibold leading-tight">No passes yet</p>
        <p className="mt-3 text-lg text-white/80">Get a free pass from any fest page and it lands here with your QR code, ready for the gate.</p>
        <Link href="/fests" className="mt-7 inline-flex items-center gap-2 rounded-full bg-white px-6 py-3.5 font-semibold text-brand transition hover:bg-tint">Browse college fests <ArrowRight className="h-4 w-4" /></Link>
      </div>
    </div>
  );
}

export function MyPasses() {
  const [festPasses, setFestPasses] = useState<FestPass[] | null>(null);
  const [regs, setRegs] = useState<Registration[]>([]);
  const [cityPasses, setCityPasses] = useState<CityPass[]>([]);
  const [certs, setCerts] = useState<Certificate[]>([]);
  const [paid, setPaid] = useState<PaymentRow[]>([]);
  const [error, setError] = useState("");

  useEffect(() => { api<Certificate[]>("/api/users/me/certificates").then(setCerts).catch(() => {}); api<PaymentRow[]>("/api/payments/mine").then(setPaid).catch(() => {}); }, []);
  useEffect(() => {
    Promise.all([api<FestPass[]>("/api/users/me/fest-passes"), api<Registration[]>("/api/fest-events/my-registrations"), api<CityPass[]>("/api/passes/my")])
      .then(([fp, r, cp]) => { setFestPasses(fp); setRegs(r); setCityPasses(cp); })
      .catch((e) => { setError(e instanceof Error ? e.message : "Could not load your passes."); setFestPasses([]); });
  }, []);

  if (festPasses === null) return <div className="space-y-6"><Skeleton className="h-80 rounded-[1.75rem]" /><Skeleton className="h-80 rounded-[1.75rem]" /></div>;
  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (festPasses.length === 0 && cityPasses.length === 0 && certs.length === 0) return <Empty />;

  const due = regs.filter((r) => r.awaiting_payment && r.approval_status !== "rejected");
  return (
    <>
      {due.length > 0 && <section aria-label="Waiting for payment" className="mb-8 space-y-3">{due.map((r) => <PayRow key={r.id} reg={r} />)}</section>}

      {festPasses.length > 0 && (
        <section aria-label="Fest passes" className={`grid gap-6 ${festPasses.length > 1 ? "2xl:grid-cols-2" : ""}`}>
          {festPasses.map((p, i) => (
            <motion.div className="min-w-0" key={p.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06, duration: 0.4, ease: [0.16, 1, 0.3, 1] }}>
              <FestTicket pass={p} regs={regs.filter((r) => r.fest_pass_id === p.id)} />
            </motion.div>
          ))}
        </section>
      )}

      {cityPasses.length > 0 && (
        <section aria-labelledby="city-h" className="mt-16">
          <Head id="city-h" title="Event passes" sub="Passes for events outside a fest." />
          <div className="grid gap-4 md:grid-cols-2">{cityPasses.map((p) => <CityTicket key={p.id} pass={p} />)}</div>
        </section>
      )}

      <MyCertificates items={certs} />
      <MyPayments items={paid} />
    </>
  );
}
