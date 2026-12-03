"use client";

import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { ArrowRight, CalendarDays, Expand, ShieldAlert } from "lucide-react";
import { api } from "@/lib/api";
import type { Fest, MemberPass } from "@/lib/types";
import { formatDay, formatTime } from "@/lib/format";
import { stockPhoto } from "@/lib/stock";
import { Pill, Skeleton } from "./ui/bits";
import { SafeImg } from "./Poster";
import { GateQr } from "./MyPasses";

/** A visiting student's pass. One QR for the whole fest; the events they are entered in sit on the same pass. No account needed. */
export function DelegatePassPage({ slug, code }: { slug: string; code: string }) {
  const [pass, setPass] = useState<MemberPass | null | "missing">(null);
  const [fest, setFest] = useState<Fest | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => { api<MemberPass>(`/api/fests/${slug}/contingents/passes/${encodeURIComponent(code)}`).then(setPass).catch(() => setPass("missing")); }, [slug, code]);
  useEffect(() => { api<Fest>(`/api/fests/${encodeURIComponent(slug)}`).then(setFest).catch(() => {}); }, [slug]);

  const backdrop = (
    <>
      <SafeImg src={fest?.banner_url} fallback={stockPhoto("Fest", 1800)} className="absolute inset-0 h-full w-full object-cover opacity-40 blur-sm" />
      <div className="absolute inset-0 bg-gradient-to-b from-ink/60 via-ink/85 to-ink" />
    </>
  );

  if (pass === null) return <section className="relative min-h-[calc(100svh-4rem)] overflow-hidden bg-ink">{backdrop}<div className="relative mx-auto max-w-md px-4 py-10"><Skeleton className="h-[34rem] rounded-[1.75rem] bg-white/10" /></div></section>;
  if (pass === "missing") {
    return (
      <section className="relative min-h-[calc(100svh-4rem)] overflow-hidden bg-ink">
        {backdrop}
        <div className="relative mx-auto max-w-md px-4 py-16">
          <div className="rounded-[1.75rem] bg-white p-8 text-center">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-red-600"><ShieldAlert className="h-7 w-7" /></span>
            <p className="mt-4 font-display text-2xl font-semibold text-ink">This pass is not valid</p>
            <p className="mt-2 text-mute">The link may be mistyped, or the college is no longer taking part. Ask your contingent leader for the link again.</p>
          </div>
        </div>
      </section>
    );
  }

  const group = pass.contingent_label === pass.college_name ? pass.college_name : `${pass.contingent_label} · ${pass.college_name}`;
  const dates = fest?.start_date ? (fest.end_date && fest.end_date !== fest.start_date ? `${formatDay(fest.start_date)} – ${formatDay(fest.end_date)}` : formatDay(fest.start_date)) : null;

  return (
    <section className="relative min-h-[calc(100svh-4rem)] overflow-hidden bg-ink">
      {backdrop}
      <div className="relative mx-auto max-w-md px-4 py-8 sm:py-14">
        <motion.article initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }} aria-label="Fest pass" className="overflow-hidden rounded-[1.75rem] bg-white shadow-[0_40px_100px_-30px_rgba(0,0,0,0.7)]">
          {/* The fest */}
          <div className="relative h-44 overflow-hidden bg-brand text-white">
            <SafeImg src={fest?.banner_url} fallback={stockPhoto("Fest", 900)} className="absolute inset-0 h-full w-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-ink/95 via-ink/45 to-ink/10" />
            <span className="absolute left-5 top-5 rounded-full bg-white px-3 py-1 text-xs font-bold uppercase tracking-wide text-brand">Visiting pass</span>
            <div className="absolute inset-x-0 bottom-0 p-5">
              <p className="font-display text-2xl font-semibold leading-tight">{pass.fest_name}</p>
              {dates && <p className="mt-1 flex items-center gap-1.5 text-sm text-white/80"><CalendarDays className="h-4 w-4" />{dates}</p>}
            </div>
          </div>

          {/* Who it is for, and the QR */}
          <div className="px-6 pb-6 pt-6 text-center">
            <p className="font-display text-3xl font-semibold leading-tight text-ink">{pass.name}</p>
            <p className="mt-1 text-mute">{group}</p>
            <div className="mt-4"><Pill tone={pass.checked_in ? "neutral" : "green"}>{pass.checked_in ? "Checked in" : "Valid for entry"}</Pill></div>
            <button onClick={() => setOpen(true)} aria-label="Show the QR code full screen" className="relative mx-auto mt-5 block w-fit rounded-2xl bg-white p-3 ring-1 ring-line transition hover:ring-brand">
              <QRCodeSVG value={pass.code} size={208} aria-label="Pass QR code" />
              <span className="absolute -bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full bg-brand px-3 py-1.5 text-xs font-semibold text-white shadow-[var(--shadow-glow)]"><Expand className="h-3.5 w-3.5" />Tap to enlarge</span>
            </button>
            <p className="mt-6 text-sm text-mute">Show this at the gate. This one QR is your pass for the whole fest.</p>
          </div>

          {/* Perforation */}
          <div className="relative">
            <div className="border-t-2 border-dashed border-line" />
            <span aria-hidden className="absolute -left-3 -top-3 h-6 w-6 rounded-full bg-ink" />
            <span aria-hidden className="absolute -right-3 -top-3 h-6 w-6 rounded-full bg-ink" />
          </div>

          {/* Their events */}
          <div className="p-6">
            <p className="text-sm font-semibold text-ink">Your events</p>
            {pass.events.length === 0 ? <p className="mt-2 text-sm text-mute">Nothing yet. Your events show up here once your leader enters you.</p> : (
              <ul className="mt-3 space-y-2">{pass.events.map((e, i) => (
                <li key={i} className="flex items-center gap-4 rounded-2xl bg-fog p-3">
                  <span className="flex w-12 shrink-0 flex-col items-center rounded-xl bg-white py-1.5 ring-1 ring-line">
                    <span className="text-[10px] font-semibold uppercase text-mute">{new Date(e.date).toLocaleDateString("en-IN", { weekday: "short" })}</span>
                    <span className="font-display text-lg font-semibold leading-none text-ink">{new Date(e.date).getDate()}</span>
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-ink">{e.title}</span>
                    <span className="block truncate text-sm text-mute">{[e.time ? formatTime(e.time) : null, e.location].filter(Boolean).join(" · ") || formatDay(e.date)}</span>
                  </span>
                </li>
              ))}</ul>
            )}
            <Link href={`/fests/${pass.fest_slug}`} className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline">About the fest <ArrowRight className="h-4 w-4" /></Link>
          </div>
        </motion.article>
      </div>
      <AnimatePresence>{open && <GateQr value={pass.code} title={pass.name} onClose={() => setOpen(false)} />}</AnimatePresence>
    </section>
  );
}

/** The link a leader sends a person on their list: it opens that person's pass. */
export function PassLink({ slug, code }: { slug: string; code: string }) {
  const [copied, setCopied] = useState(false);
  const url = () => `${window.location.origin}/visiting-pass/${slug}/${code}`;
  const copy = async () => { try { await navigator.clipboard.writeText(url()); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { window.prompt("Copy this link", url()); } };
  return (
    <span className="flex gap-3 whitespace-nowrap">
      <a href={`/visiting-pass/${slug}/${code}`} target="_blank" rel="noreferrer" className="font-semibold underline underline-offset-4">Pass</a>
      <button type="button" onClick={copy} className="font-semibold underline underline-offset-4">{copied ? "Copied" : "Copy link"}</button>
    </span>
  );
}
