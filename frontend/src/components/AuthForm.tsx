"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { QrCode, Ticket, Users } from "lucide-react";
import type { ArtTile } from "@/lib/authArt";
import { PosterArt } from "./Poster";
import { useAuth } from "@/lib/auth";
import { Button } from "./ui/Button";
import { ErrorNote, Field, Notice } from "./ui/bits";
import { GoogleButton } from "./GoogleButton";

/** Only follow same-site paths after signing in, so a crafted link cannot send people elsewhere. */
const safeNext = (next: string | undefined) => (next && next.startsWith("/") && !next.startsWith("//") ? next : "/");

const PERKS = [
  { icon: Ticket, text: "Register for any fest event in one tap" },
  { icon: QrCode, text: "One QR pass per fest, ready at the gate" },
  { icon: Users, text: "Free for students, always" },
];

/** Where someone lands after signing in when they did not arrive from a specific page. */
const HOME: Record<string, string> = { admin: "/admin", organizer: "/dashboard" };

export function AuthForm({ mode, next, expired, art = [], liveFests = 0 }: { mode: "login" | "signup"; next?: string; expired?: boolean; art?: ArtTile[]; liveFests?: number }) {
  const { user, loading, login, signup, googleSignIn } = useAuth();
  const router = useRouter();
  const [f, setF] = useState({ first_name: "", last_name: "", email: "", date_of_birth: "", password: "", confirm: "", accept_terms: false });
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState<{ text: string; to: string } | null>(null);
  const isSignup = mode === "signup";
  const nextQuery = next ? `?next=${encodeURIComponent(next)}` : "";
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value }));

  // Someone who is already signed in has no use for this page
  useEffect(() => { if (!loading && user && !busy && !notice) router.replace(next ? safeNext(next) : (HOME[user.role] ?? "/")); }, [loading, user, busy, notice, router, next]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (isSignup && f.password !== f.confirm) { setError("The two passwords do not match."); return; }
    setBusy(true);
    try {
      const result = isSignup
        ? await signup({ first_name: f.first_name.trim(), last_name: f.last_name.trim(), email: f.email.trim(), date_of_birth: f.date_of_birth, password: f.password, accept_terms: f.accept_terms })
        : await login(f.email.trim(), f.password);
      router.push(next ? safeNext(next) : (HOME[result.role] ?? "/"));
    } catch (err) { setError(err instanceof Error ? err.message : "Something went wrong."); setBusy(false); }
  };

  const google = async (credential: string) => {
    setBusy(true); setError("");
    try {
      const result = await googleSignIn(credential);
      const to = next ? safeNext(next) : (HOME[result.role] ?? "/");
      // Something to read first, such as the old password being switched off when Google is linked
      if (result.notice) { setNotice({ text: result.notice, to }); setBusy(false); } else router.push(to);
    } catch (err) { setError(err instanceof Error ? err.message : "Google sign-in failed."); setBusy(false); }
  };

  if (notice) {
    return (
      <div className="mx-auto flex min-h-[calc(100vh-9rem)] max-w-md flex-col justify-center gap-5 px-5">
        <Notice tone="info">{notice.text}</Notice>
        <Button size="lg" onClick={() => router.push(notice.to)}>Continue</Button>
      </div>
    );
  }

  return (
    <div className="grid min-h-[calc(100svh-4rem)] lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      {/* A slow wall of what is on HiveOut right now */}
      <aside className="relative overflow-hidden bg-ink text-white lg:sticky lg:top-[var(--chrome-h)] lg:h-[calc(100svh-var(--chrome-h))]">
        <ArtWall tiles={art} />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink via-ink/70 to-ink/30 lg:bg-gradient-to-tr lg:from-ink lg:via-ink/75 lg:to-ink/20" />
        <div className="relative flex h-full flex-col justify-end px-5 pb-8 pt-40 sm:px-8 lg:p-14">
          {liveFests > 0 && <p className="mb-4 inline-flex w-fit items-center gap-2 rounded-full bg-white/12 px-3 py-1.5 text-sm font-semibold ring-1 ring-white/25 backdrop-blur"><span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" /><span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" /></span>{liveFests} fest{liveFests === 1 ? "" : "s"} live now</p>}
          <h2 className="max-w-lg text-balance font-display text-4xl font-semibold leading-[1.02] sm:text-5xl lg:text-6xl">Your fest season starts here.</h2>
          <ul className="mt-8 hidden space-y-4 lg:block">{PERKS.map(({ icon: Icon, text }) => <li key={text} className="flex items-center gap-3 font-medium"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25 backdrop-blur"><Icon className="h-5 w-5" /></span>{text}</li>)}</ul>
        </div>
      </aside>

      <div className="flex items-start justify-center px-5 py-10 sm:px-8 lg:items-center lg:py-14">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }} className="w-full max-w-md">
          <div role="tablist" aria-label="Sign in or create an account" className="mb-8 grid grid-cols-2 rounded-full bg-wash p-1">
            {([["login", "Sign in"], ["signup", "Create account"]] as const).map(([m, label]) => (
              <Link key={m} role="tab" aria-selected={mode === m} href={`/${m}${nextQuery}`} replace
                className={`rounded-full py-2.5 text-center text-sm font-semibold transition ${mode === m ? "bg-white text-brand shadow-[var(--shadow-card)]" : "text-mute hover:text-ink"}`}>{label}</Link>
            ))}
          </div>
          <h1 className="font-display text-4xl font-semibold text-ink sm:text-[2.75rem] sm:leading-[1.05]">{isSignup ? "Create your account" : "Welcome back"}</h1>
          <p className="mb-8 mt-2 text-mute">{isSignup ? "One free account for every fest on HiveOut." : "Sign in to see your passes and register for events."}</p>
          <GoogleButton onCredential={google} label={isSignup ? "signup_with" : "signin_with"} />
          <div className="my-6 flex items-center gap-3 text-xs font-semibold uppercase tracking-wider text-mute"><span className="h-px flex-1 bg-line" />or with email<span className="h-px flex-1 bg-line" /></div>
          <form onSubmit={submit} className="space-y-4">
            <ErrorNote>{error}</ErrorNote>
            {error.toLowerCase().includes("admin sign-in") && <p className="text-sm"><Link href="/admin/login" className="font-semibold underline underline-offset-4">Go to the admin sign-in</Link></p>}
            {expired && !error && <Notice tone="warn">You were signed out for your security. Please sign in again.</Notice>}
            {isSignup && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="First name"><input className="field" required autoComplete="given-name" value={f.first_name} onChange={set("first_name")} /></Field>
                <Field label="Last name"><input className="field" required autoComplete="family-name" value={f.last_name} onChange={set("last_name")} /></Field>
              </div>
            )}
            <Field label="Email"><input className="field" type="email" required autoComplete="email" value={f.email} onChange={set("email")} placeholder="you@example.com" /></Field>
            {isSignup && <Field label="Date of birth" hint="You need to be at least 13."><input className="field" type="date" required autoComplete="bday" max={new Date(new Date().setFullYear(new Date().getFullYear() - 13)).toISOString().slice(0, 10)} min="1920-01-01" value={f.date_of_birth} onChange={set("date_of_birth")} /></Field>}
            <Field label="Password">
              <div className="relative">
                <input className="field pr-16" type={showPassword ? "text" : "password"} required minLength={isSignup ? 8 : undefined} autoComplete={isSignup ? "new-password" : "current-password"} value={f.password} onChange={set("password")} placeholder={isSignup ? "At least 8 characters" : "Your password"} />
                <button type="button" onClick={() => setShowPassword((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-mute hover:text-ink">{showPassword ? "Hide" : "Show"}</button>
              </div>
            </Field>
            {!isSignup && <p className="-mt-2 text-right text-sm"><Link href="/forgot-password" className="font-semibold text-mute underline underline-offset-4 hover:text-ink">Forgot password?</Link></p>}
            {isSignup && <Field label="Confirm password"><input className="field" type={showPassword ? "text" : "password"} required autoComplete="new-password" value={f.confirm} onChange={set("confirm")} /></Field>}
            {isSignup && (
              <label className="flex items-start gap-3 text-sm text-ink/80">
                <input type="checkbox" required className="mt-0.5 h-4 w-4 accent-[#26356f]" checked={f.accept_terms} onChange={set("accept_terms")} />
                <span>I agree to HiveOut&apos;s terms of use and privacy policy.</span>
              </label>
            )}
            <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? "Please wait…" : isSignup ? "Create account" : "Sign in"}</Button>
          </form>
          <p className="mt-6 text-center text-sm text-mute">{isSignup ? "Already have an account? " : "New to HiveOut? "}<Link href={`${isSignup ? "/login" : "/signup"}${nextQuery}`} className="font-semibold text-brand underline underline-offset-4">{isSignup ? "Sign in" : "Create an account"}</Link></p>
        </motion.div>
      </div>
    </div>
  );
}

/** Three columns of fest and event pictures drifting upward (one row sliding sideways on phones). */
function ArtWall({ tiles }: { tiles: ArtTile[] }) {
  if (tiles.length === 0) return null;
  // Repeat short lists so every column is full
  const pool = Array.from({ length: Math.max(1, Math.ceil(12 / tiles.length)) }, () => tiles).flat();
  const cols = [0, 1, 2].map((c) => pool.filter((_, i) => i % 3 === c));
  const Tile = ({ t, className }: { t: ArtTile; className: string }) => (
    <div className={`relative shrink-0 overflow-hidden rounded-2xl bg-brand ${className}`}>
      <PosterArt id={t.id} title={t.title} image={t.image} category={t.category} />
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/80 to-transparent p-3 pt-8"><p className="truncate text-sm font-semibold">{t.title}</p></div>
    </div>
  );
  return (
    <div aria-hidden className="absolute inset-0">
      {/* Phones: one sliding row across the top */}
      <div className="flex overflow-hidden pt-4 lg:hidden">
        <div className="marquee-track flex shrink-0 gap-3 pr-3" style={{ animationDuration: "50s" }}>
          {[...pool, ...pool].map((t, i) => <Tile key={i} t={t} className="h-32 w-44" />)}
        </div>
      </div>
      {/* Desktop: three tilted columns rising at different speeds */}
      <div className="absolute -inset-x-10 -top-24 bottom-0 hidden rotate-[-4deg] grid-cols-3 gap-4 lg:grid">
        {cols.map((col, c) => (
          <div key={c} className="overflow-hidden">
            <div className="rise-track flex flex-col gap-4" style={{ animationDuration: `${70 + c * 18}s`, animationDirection: c === 1 ? "reverse" : "normal" }}>
              {[...col, ...col].map((t, i) => <Tile key={i} t={t} className="aspect-[4/5] w-full" />)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
