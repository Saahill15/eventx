"use client";

import { useEffect, useState } from "react";
import { Check, Ticket } from "lucide-react";
import { stockPhoto } from "@/lib/stock";
import { SafeImg } from "./Poster";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { FestPass } from "@/lib/types";
import { Button } from "./ui/Button";
import { ErrorNote } from "./ui/bits";

/** The free fest pass as a ticket: the fest's picture on top, what the pass gets you, and the button. */
export function EntryPassPanel({ slug, name, isLive, image, dates }: { slug: string; name: string; isLive: boolean; image?: string | null; dates?: string | null }) {
  const { user, loading } = useAuth();
  const [pass, setPass] = useState<FestPass | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) { setPass(null); return; }
    api<FestPass>(`/api/fests/${slug}/my-pass`).then(setPass).catch(() => setPass(null));
  }, [user, slug]);

  if (!isLive) return null;

  const claim = async () => {
    setBusy(true); setError("");
    try { setPass(await api<FestPass>(`/api/fests/${slug}/entry-pass`, { method: "POST" })); }
    catch (e) { setError(e instanceof Error ? e.message : "Something went wrong."); }
    finally { setBusy(false); }
  };

  return (
    <div id="pass" className="scroll-mt-36 overflow-hidden rounded-[1.5rem] bg-white shadow-[var(--shadow-card)] ring-1 ring-line">
      <div className="relative h-36 overflow-hidden bg-brand">
        <SafeImg src={image} fallback={stockPhoto("Fest", 900)} className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink/90 via-ink/40 to-ink/10" />
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-5 text-white">
          <div className="min-w-0"><p className="text-xs font-bold uppercase tracking-wide text-brand-soft">Fest pass</p><p className="truncate font-display text-xl font-semibold">{name}</p>{dates && <p className="text-sm text-white/75">{dates}</p>}</div>
          <p className="shrink-0 font-display text-4xl font-semibold">Free</p>
        </div>
      </div>
      <div className="relative">
        <div className="border-t-2 border-dashed border-line" />
        <span aria-hidden className="absolute -left-3 -top-3 h-6 w-6 rounded-full bg-fog" />
        <span aria-hidden className="absolute -right-3 -top-3 h-6 w-6 rounded-full bg-fog" />
      </div>
      <div className="p-6">
        <ul className="space-y-2.5 text-[15px]">{["Entry to the fest with a QR code", "Register for any event", "Keep every pass in one place"].map((t) => <li key={t} className="flex items-center gap-2.5 text-ink"><span className="flex h-5 w-5 items-center justify-center rounded-full bg-tint text-brand"><Check className="h-3 w-3" /></span>{t}</li>)}</ul>
        <div className="mt-6 space-y-3">
          <ErrorNote>{error}</ErrorNote>
          {loading ? <div className="h-14 animate-pulse rounded-full bg-wash" /> : pass?.status === "blocked" ? (
            <p className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">Your pass for this fest is blocked, so it will not work at the gate or for events. Contact the fest team if you think this is a mistake.</p>
          ) : pass ? (
            <Button href="/my-passes" size="lg" className="w-full"><Ticket className="h-4 w-4" />You have your pass. View it</Button>
          ) : user ? (
            <Button onClick={claim} disabled={busy} size="lg" className="w-full">{busy ? "Getting pass…" : "Get my free pass"}</Button>
          ) : (
            <Button href={`/login?next=${encodeURIComponent(`/fests/${slug}`)}`} size="lg" className="w-full">Sign in to get it</Button>
          )}
        </div>
      </div>
    </div>
  );
}
