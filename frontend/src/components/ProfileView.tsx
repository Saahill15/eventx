"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BadgeCheck, CalendarDays, KeyRound, LogOut, MonitorSmartphone, Ticket, UserRound, GraduationCap } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { AuthSession, College } from "@/lib/types";
import { stockPhoto } from "@/lib/stock";
import { Button } from "./ui/Button";
import { StudentVerification } from "./StudentVerification";
import { ErrorNote, Field, Notice, Pill } from "./ui/bits";

const when = (iso: string) => new Date(iso + "Z").toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const device = (ua: string | null) => (ua ? (/iPhone|Android|Mobile/i.test(ua) ? "Phone" : /Mac|Windows|Linux/i.test(ua) ? "Computer" : "Browser") + (/Chrome\//.test(ua) && !/Edg/.test(ua) ? " · Chrome" : /Safari\//.test(ua) && !/Chrome/.test(ua) ? " · Safari" : /Firefox\//.test(ua) ? " · Firefox" : "") : "Unknown device");

/** One settings block: a heading with a short line under it, then its content. */
function Block({ id, title, sub, action, children }: { id?: string; title: string; sub?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={id ? `${id}-h` : undefined} className="scroll-mt-24 rounded-[1.5rem] bg-white p-6 ring-1 ring-line sm:p-8">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id={id ? `${id}-h` : undefined} className="font-display text-2xl font-semibold text-ink">{title}</h2>
          {sub && <p className="mt-1 text-sm text-mute">{sub}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Name and mobile number. The email is the sign-in and cannot be changed here. */
function Details() {
  const { user, refresh } = useAuth();
  const [f, setF] = useState({ first_name: user?.first_name ?? "", last_name: user?.last_name ?? "", phone: user?.phone ?? "" });
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => { setSaved(false); setF((x) => ({ ...x, [k]: e.target.value })); };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      await api("/api/users/me", { method: "PATCH", body: { first_name: f.first_name, last_name: f.last_name, phone: f.phone || null } });
      await refresh(); setSaved(true);
    } catch (err) { setError(err instanceof Error ? err.message : "Could not save."); }
    setBusy(false);
  };

  return (
    <Block id="details" title="Your details" sub="Fests see this name on your pass and certificates.">
    <form onSubmit={save} className="space-y-5">
      <ErrorNote>{error}</ErrorNote>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="First name"><input className="field" required value={f.first_name} onChange={set("first_name")} /></Field>
        <Field label="Last name"><input className="field" required value={f.last_name} onChange={set("last_name")} /></Field>
        <Field label="Mobile number"><input className="field" type="tel" value={f.phone} onChange={set("phone")} /></Field>
        <Field label="Email" hint="Your sign-in. It cannot be changed."><input className="field" value={user?.email ?? ""} disabled /></Field>
      </div>
      <div className="flex items-center gap-3"><Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save"}</Button>{saved && <span className="text-sm font-medium text-emerald-700">Saved</span>}</div>
    </form>
    </Block>
  );
}

function Security() {
  const router = useRouter();
  const { logout } = useAuth();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [sessions, setSessions] = useState<AuthSession[] | null>(null);

  const load = useCallback(() => { api<AuthSession[]>("/api/auth/sessions").then(setSessions).catch(() => setSessions([])); }, []);
  useEffect(load, [load]);

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(""); setNote("");
    try {
      await api("/api/users/me/password", { method: "POST", body: { current_password: current, new_password: next } });
      setCurrent(""); setNext(""); setNote("Password changed. Your other devices were signed out."); load();
    } catch (err) { setError(err instanceof Error ? err.message : "Could not change the password."); }
    setBusy(false);
  };
  const end = async (id: string) => { await api(`/api/auth/sessions/${id}`, { method: "DELETE" }).catch(() => {}); load(); };

  const { user } = useAuth();
  return (
    <>
      {user && !user.has_password ? (
        <Block id="password" title="Password" sub="You sign in with Google. To also sign in with your email and a password, set one with a reset link.">
          <Button href="/forgot-password" variant="outline">Set a password</Button>
        </Block>
      ) : (
      <Block id="password" title="Change password" sub="Changing it signs out your other devices.">
      <form onSubmit={changePassword} className="space-y-5">
        <ErrorNote>{error}</ErrorNote>
        {note && <Notice tone="ok">{note}</Notice>}
        <Field label="Current password"><input className="field" type="password" required autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} /></Field>
        <Field label="New password" hint="At least 8 characters."><input className="field" type="password" required minLength={8} autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} /></Field>
        <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Change password"}</Button>
      </form>
      {user?.google_linked && <p className="mt-5 text-sm text-mute">Your Google account is linked: you can also sign in with Google.</p>}
      </Block>
      )}

      <Block id="devices" title="Where you are signed in" sub="End any session you do not recognise."
        action={<Button size="sm" variant="outline" onClick={async () => { await api("/api/auth/logout-all", { method: "POST" }).catch(() => {}); logout(); router.push("/login"); }}>Sign out everywhere</Button>}>
        {sessions === null ? <p className="text-sm text-mute">Loading…</p> : (
          <ul className="space-y-2">
            {sessions.map((s) => (
              <li key={s.id} className="flex items-center gap-4 rounded-2xl bg-fog p-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-brand ring-1 ring-line"><MonitorSmartphone className="h-5 w-5" /></span>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-semibold text-ink">{device(s.user_agent)} {s.current && <Pill tone="green">This device</Pill>}</p>
                  <p className="text-xs text-mute">Signed in {when(s.created_at)} · last active {when(s.last_seen_at)}{s.ip ? ` · ${s.ip}` : ""}</p>
                </div>
                {!s.current && <button onClick={() => end(s.id)} className="shrink-0 rounded-full px-3 py-1.5 text-sm font-semibold text-red-600 transition hover:bg-red-50">End</button>}
              </li>
            ))}
          </ul>
        )}
      </Block>
    </>
  );
}

const NAV = [
  { id: "details", label: "Your details", icon: UserRound },
  { id: "student", label: "Student status", icon: GraduationCap },
  { id: "password", label: "Password", icon: KeyRound },
  { id: "devices", label: "Devices", icon: MonitorSmartphone },
];

export function ProfileView() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [college, setCollege] = useState<string | null>(null);
  useEffect(() => {
    if (!user?.college_id) return;
    api<College[]>("/api/colleges/").then((cs) => setCollege(cs.find((c) => c.id === user.college_id)?.name ?? null)).catch(() => {});
  }, [user?.college_id]);
  if (!user) return null;

  const role = user.role === "organizer" ? "Organiser" : user.role === "admin" ? "Admin" : "Member";
  const since = new Date(user.created_at).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
  const initials = (user.first_name?.[0] ?? user.name[0] ?? "?").toUpperCase() + (user.last_name?.[0] ?? "").toUpperCase();
  const nav = user.role === "admin" ? NAV.filter((n) => n.id !== "student") : NAV;
  const signOut = () => { logout(); router.push("/"); };

  return (
    <>
      <section className="relative overflow-hidden bg-ink text-white">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={stockPhoto("Cultural", 1800)} alt="" referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full object-cover opacity-45" />
        <div className="absolute inset-0 bg-gradient-to-r from-ink/95 via-ink/70 to-ink/30" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink/80 to-transparent" />
        <div className="wrap relative flex flex-col gap-6 pb-12 pt-12 sm:flex-row sm:items-end sm:pb-14 sm:pt-16">
          <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-full bg-brand font-display text-4xl font-semibold ring-4 ring-white/90 sm:h-32 sm:w-32 sm:text-5xl">{initials}</div>
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-display text-[2.5rem] font-semibold leading-[1.02] sm:text-6xl">{user.name}</h1>
            <p className="mt-2 truncate text-white/75">{user.email}</p>
            <div className="mt-4 flex flex-wrap gap-2 text-sm">
              <span className="rounded-full bg-white px-3 py-1 font-semibold text-brand">{role}</span>
              {user.is_student_verified && <span className="flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 font-medium ring-1 ring-white/25 backdrop-blur"><BadgeCheck className="h-4 w-4" />Verified student{college ? ` · ${college}` : ""}</span>}
              <span className="flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 font-medium ring-1 ring-white/25 backdrop-blur"><CalendarDays className="h-4 w-4" />On HiveOut since {since}</span>
            </div>
          </div>
          {user.role !== "admin" && <Link href="/my-passes" className="inline-flex shrink-0 items-center gap-2 self-start rounded-full bg-white px-5 py-3 font-semibold text-brand transition hover:bg-tint sm:self-end"><Ticket className="h-4 w-4" />My passes</Link>}
        </div>
      </section>

      <div className="wrap mt-8 grid gap-6 sm:mt-10 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10">
        <nav aria-label="Profile sections" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 lg:sticky lg:top-24 lg:mx-0 lg:block lg:space-y-1 lg:self-start lg:overflow-visible lg:rounded-[1.5rem] lg:bg-white lg:p-3 lg:ring-1 lg:ring-line">
          {nav.map(({ id, label, icon: Icon }) => (
            <a key={id} href={`#${id}`} className="flex shrink-0 items-center gap-3 rounded-full bg-white px-4 py-2.5 text-sm font-semibold text-ink shadow-[var(--shadow-card)] ring-1 ring-line transition hover:bg-tint hover:text-brand lg:rounded-xl lg:shadow-none lg:ring-0">
              <Icon className="h-4 w-4 text-brand" />{label}
            </a>
          ))}
          <button onClick={signOut} className="flex shrink-0 items-center gap-3 rounded-full bg-white px-4 py-2.5 text-sm font-semibold text-red-600 shadow-[var(--shadow-card)] ring-1 ring-line transition hover:bg-red-50 lg:mt-2 lg:w-full lg:rounded-xl lg:border-t lg:border-line lg:shadow-none lg:ring-0">
            <LogOut className="h-4 w-4" />Sign out
          </button>
        </nav>

        <div className="min-w-0 space-y-6 2xl:grid 2xl:grid-cols-2 2xl:items-start 2xl:gap-6 2xl:space-y-0">
          {user.role === "admin" && <div className="2xl:col-span-2"><Notice tone="info">Admin sessions end after 15 minutes without activity and after 8 hours at most.</Notice></div>}
          <Details />
          {user.role !== "admin" && <StudentVerification />}
          <Security />
        </div>
      </div>
    </>
  );
}
