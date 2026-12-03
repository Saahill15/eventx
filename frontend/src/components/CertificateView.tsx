"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Printer, ShieldAlert, ShieldCheck } from "lucide-react";
import { api } from "@/lib/api";
import type { Certificate, CertificateCheck } from "@/lib/types";
import { formatDay } from "@/lib/format";
import { stockPhoto } from "@/lib/stock";
import { Button } from "./ui/Button";
import { Skeleton } from "./ui/bits";

/** The certificate itself, laid out to print on one landscape A4 page. */
export function CertificateSheet({ c }: { c: Certificate }) {
  const [url, setUrl] = useState("");
  useEffect(() => setUrl(`${window.location.origin}/certificates/${c.code}`), [c.code]);
  return (
    <article aria-label="Certificate" className={`relative mx-auto w-full max-w-5xl overflow-hidden sm:aspect-[1.414/1] print:aspect-[1.414/1] bg-white text-ink shadow-[0_40px_100px_-30px_rgba(22,28,56,0.55)] print:max-w-none print:shadow-none ${c.revoked ? "opacity-70" : ""}`}>
      {/* Soft indigo corners */}
      <div aria-hidden className="absolute -left-24 -top-24 h-56 w-56 rounded-full bg-tint" />
      <div aria-hidden className="absolute -bottom-24 -right-24 h-56 w-56 rounded-full bg-tint" />
      {/* Indigo frame with a fine inner rule */}
      <div className="absolute inset-0 border-[10px] border-brand sm:border-[16px]" />
      <div className="absolute inset-[16px] border border-brand/30 sm:inset-[26px]" />

      {c.revoked && <p className="absolute inset-x-0 top-1/2 z-10 -translate-y-1/2 -rotate-12 text-center font-display text-6xl font-bold uppercase tracking-widest text-red-600/40 sm:text-8xl">Withdrawn</p>}

      <div className="relative flex h-full flex-col items-center justify-between gap-7 px-8 py-10 text-center sm:gap-0 sm:px-16 sm:py-14">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.35em] text-brand sm:text-xs">{c.fest_name}</p>
          <h1 className="mt-2 font-display text-2xl font-semibold leading-tight sm:mt-4 sm:text-5xl">{c.title}</h1>
        </div>

        <div className="max-w-2xl">
          <p className="text-[11px] uppercase tracking-[0.2em] text-mute sm:text-sm">This is proudly given to</p>
          <p className="mx-auto mt-2 w-fit border-b-2 border-brand/25 px-6 pb-2 font-display text-3xl font-semibold text-brand sm:mt-3 sm:text-6xl">{c.recipient_name}</p>
          {c.college_name && <p className="mt-2 text-xs text-mute sm:text-base">{c.college_name}</p>}
          {c.award_text && <p className="mt-3 inline-block rounded-full bg-brand px-4 py-1 text-xs font-semibold text-white sm:text-sm">{c.award_text}</p>}
          <p className="mt-3 line-clamp-4 whitespace-pre-line text-xs leading-relaxed text-ink/80 sm:mt-5 sm:text-lg">{c.body}</p>
        </div>

        <div className="flex w-full items-end justify-between gap-4">
          <div className="hidden w-16 sm:block sm:w-20" />
          {c.signatories.length > 0 ? (
            <div className="flex flex-1 flex-wrap justify-center gap-6 sm:gap-12">{c.signatories.map((s, i) => <div key={i} className="min-w-24 border-t border-ink/40 pt-1 text-[10px] sm:min-w-36 sm:text-sm"><p className="font-semibold">{s.name}</p><p className="text-mute">{s.title}</p></div>)}</div>
          ) : <div className="flex-1" />}
          <div className="flex shrink-0 flex-col items-center gap-1">
            {url && <QRCodeSVG value={url} size={72} className="h-12 w-12 sm:h-20 sm:w-20" aria-label="Scan to check this certificate" />}
            <p className="font-mono text-[8px] text-mute sm:text-[10px]">{c.code}</p>
          </div>
        </div>
        <p className="mt-2 text-[8px] text-mute sm:text-[11px]">Issued {formatDay(c.issued_at.slice(0, 10))} on HiveOut · scan the code to check it</p>
      </div>
    </article>
  );
}

/** The public check page: anyone with the code (or QR link) can see whether it is real. */
export function CertificateCheckPage({ code }: { code: string }) {
  const [result, setResult] = useState<CertificateCheck | null | "missing">(null);
  useEffect(() => { api<CertificateCheck>(`/api/certificates/${encodeURIComponent(code)}`).then(setResult).catch(() => setResult("missing")); }, [code]);

  if (result === null) return <Band><Skeleton className="mx-auto aspect-[1.414/1] max-w-5xl rounded-none bg-white/10" /></Band>;
  if (result === "missing" || !result.certificate) {
    return (
      <Band>
        <div className="mx-auto max-w-xl rounded-[1.5rem] bg-white p-8 text-center text-ink sm:p-10">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-red-600"><ShieldAlert className="h-7 w-7" /></span>
          <p className="mt-4 font-display text-2xl font-semibold">We have no certificate with this code</p>
          <p className="mt-2 text-mute">Check the code for typing mistakes. It has ten letters and numbers. If it still fails, ask the fest that gave it to you.</p>
          <Button href="/" className="mt-6">Back to HiveOut</Button>
        </div>
      </Band>
    );
  }

  const c = result.certificate;
  return (
    <Band>
      <div className="mx-auto mb-8 flex max-w-5xl flex-wrap items-center justify-between gap-4 print:hidden">
        <div role="status" className="flex items-center gap-4">
          <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${result.revoked ? "bg-red-500/20 text-red-300" : "bg-emerald-400/20 text-emerald-300"}`}>{result.revoked ? <ShieldAlert className="h-6 w-6" /> : <ShieldCheck className="h-6 w-6" />}</span>
          <div>
            <p className="font-display text-xl font-semibold text-white sm:text-2xl">{result.revoked ? "This certificate was withdrawn" : "This is a real certificate"}</p>
            <p className="text-sm text-white/70">{result.revoked ? `${c.revoked_reason ? `${c.revoked_reason}. ` : ""}It is no longer valid.` : `Issued by ${c.fest_name} on HiveOut, ${formatDay(c.issued_at.slice(0, 10))}.`}</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {c.has_account && <Link href="/my-passes#certificates" className="rounded-full px-4 py-2.5 text-sm font-semibold text-white/85 ring-1 ring-white/25 transition hover:bg-white/10">My certificates</Link>}
          {!result.revoked && <button onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-brand transition hover:bg-tint"><Printer className="h-4 w-4" />Print or save as PDF</button>}
        </div>
      </div>
      <CertificateSheet c={c} />
    </Band>
  );
}

/** A dark photo band the certificate sits on. Gone when printing, so only the sheet prints. */
function Band({ children }: { children: React.ReactNode }) {
  return (
    <section className="relative overflow-hidden bg-ink print:overflow-visible print:bg-white">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={stockPhoto("Cultural", 1800)} alt="" referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full object-cover opacity-30 print:hidden" />
      <div className="absolute inset-0 bg-gradient-to-b from-ink/60 via-ink/80 to-ink print:hidden" />
      <div className="wrap relative py-10 sm:py-16 print:p-0">{children}</div>
    </section>
  );
}
