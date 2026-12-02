"use client";

import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { MemberPass } from "@/lib/types";
import { formatDay } from "@/lib/format";
import { Skeleton } from "./ui/bits";

/** A visiting student's pass. One QR for the whole fest; the events they are entered in sit on the same pass. No account needed. */
export function DelegatePassPage({ slug, code }: { slug: string; code: string }) {
  const [pass, setPass] = useState<MemberPass | null | "missing">(null);
  useEffect(() => { api<MemberPass>(`/api/fests/${slug}/contingents/passes/${encodeURIComponent(code)}`).then(setPass).catch(() => setPass("missing")); }, [slug, code]);
  if (pass === null) return <Skeleton className="mx-auto h-96 max-w-md" />;
  if (pass === "missing") {
    return (
      <div className="mx-auto max-w-md rounded-3xl bg-wash p-8 text-center">
        <p className="font-display text-2xl font-bold">This pass is not valid</p>
        <p className="mt-2 text-mute">The link may be mistyped, or the college is no longer taking part. Ask your contingent leader for the link again.</p>
      </div>
    );
  }
  return (
    <article className="mx-auto max-w-md space-y-5 rounded-3xl bg-white p-7 text-center shadow-sm ring-1 ring-black/10" aria-label="Fest pass">
      <p className="text-xs font-bold uppercase tracking-[0.25em] text-mute">{pass.fest_name}</p>
      <div className="mx-auto w-fit rounded-2xl bg-white p-3 ring-1 ring-black/10"><QRCodeSVG value={pass.code} size={208} aria-label="Pass QR code" /></div>
      <div>
        <p className="font-display text-3xl font-bold tracking-tight">{pass.name}</p>
        <p className="text-mute">{pass.contingent_label === pass.college_name ? pass.college_name : `${pass.contingent_label} · ${pass.college_name}`}</p>
      </div>
      {pass.checked_in && <p className="rounded-full bg-chip px-4 py-1.5 text-sm font-semibold text-chip-ink">Checked in</p>}
      <div className="text-left">
        <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-chip-ink">Your events</p>
        {pass.events.length === 0 ? <p className="text-sm text-mute">Nothing yet. Your events show up here once your leader enters you.</p> : (
          <ul className="divide-y divide-black/5 text-sm">{pass.events.map((e, i) => <li key={i} className="py-2.5"><p className="font-semibold">{e.title}</p><p className="text-mute">{formatDay(e.date)}{e.time ? ` · ${e.time}` : ""}{e.location ? ` · ${e.location}` : ""}</p></li>)}</ul>
        )}
      </div>
      <p className="text-xs text-mute">Show this at the gate. This one QR is your pass for the whole fest. <Link href={`/fests/${pass.fest_slug}`} className="font-semibold underline underline-offset-4">About the fest</Link></p>
    </article>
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
