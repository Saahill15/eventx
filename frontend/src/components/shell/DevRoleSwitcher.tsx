"use client";

import { useEffect, useRef, useState } from "react";
import { API_URL } from "@/lib/api";
import { useAuth } from "@/lib/auth";

/**
 * Local development only. A small pill that opens when you point at it, and signs you in as an admin, organiser, student, ordinary member or contingent leader in one
 * click. It renders nothing in a production build, and nothing unless the API answers /api/dev/status, which it does
 * only when the API runs on this machine with DEV_ROLE_SWITCHER=1.
 */
const DEMO_FEST = "dev-demo-fest";
const GROUPS = [
  { title: "Site", personas: [
    { key: "admin", label: "Admin", home: "/admin" },
    { key: "student", label: "Student", home: "/" },
    { key: "user", label: "User", home: "/" },
  ] },
  { title: "Dev Demo Fest: committee", personas: [
    { key: "organizer", label: "Organiser", home: `/dashboard/fests/${DEMO_FEST}` },
    { key: "director", label: "Director", home: `/dashboard/fests/${DEMO_FEST}` },
    { key: "core", label: "Core", home: `/dashboard/fests/${DEMO_FEST}` },
    { key: "volunteer", label: "Volunteer", home: `/dashboard/fests/${DEMO_FEST}` },
  ] },
  { title: "Dev Demo Fest: visiting college", personas: [
    { key: "leader", label: "Leader", home: `/fests/${DEMO_FEST}/contingent` },
    { key: "acl", label: "Assistant", home: `/fests/${DEMO_FEST}/contingent` },
  ] },
] as const;
type Persona = (typeof GROUPS)[number]["personas"][number];

export function DevRoleSwitcher() {
  const { user, loading, devSwitch, logout } = useAuth();
  const [available, setAvailable] = useState(false);
  const [open, setOpen] = useState(false);   // opens when the pointer is over it, closes shortly after it leaves
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    fetch(`${API_URL}/api/dev/status`, { cache: "no-store" })
      .then((res) => setAvailable(res.ok))
      .catch(() => setAvailable(false));
  }, []);

  if (process.env.NODE_ENV === "production" || !available || loading) return null;

  // Which persona is signed in right now
  const devKey = user?.email?.toLowerCase().endsWith("@dev.hiveout.test") ? user.email.split("@")[0] : null;
  const current = !user ? null : devKey ? devKey : user.role === "admin" ? "admin" : user.role === "organizer" ? "organizer" : user.is_student_verified ? "student" : "user";

  const show = () => { if (closeTimer.current) clearTimeout(closeTimer.current); setOpen(true); };
  const hideSoon = () => { if (closeTimer.current) clearTimeout(closeTimer.current); closeTimer.current = setTimeout(() => setOpen(false), 350); };

  const go = async (key: Persona) => {
    setBusy(key.key);
    setError("");
    try {
      await devSwitch(key.key);
      window.location.assign(key.home); // a full load, so nothing from the previous sign-in is left on screen
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not switch");
      setBusy(null);
    }
  };

  return (
    <div className="fixed bottom-4 left-4 z-[90]" onMouseEnter={show} onMouseLeave={hideSoon} onFocus={show} onBlur={hideSoon}>
      {!open ? (
        <button
          onClick={show}
          className="rounded-full bg-ink px-4 py-2 text-xs font-semibold text-white shadow-[var(--shadow-pop)]"
          aria-label="Open the developer role switcher"
        >
          Dev · {current ?? "signed out"}
        </button>
      ) : (
        <div className="w-64 rounded-2xl bg-ink p-3 text-white shadow-[var(--shadow-pop)]" role="region" aria-label="Developer role switcher">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-white/60">Dev · switch role</p>
          <div className="space-y-2.5">
            {GROUPS.map((g) => (
              <div key={g.title}>
                <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-white/45">{g.title}</p>
                <div className="flex flex-wrap gap-1.5">
                  {g.personas.map((p) => (
                    <button
                      key={p.key}
                      onClick={() => go(p)}
                      disabled={busy !== null}
                      aria-pressed={current === p.key}
                      className={`rounded-lg px-2.5 py-1.5 text-[13px] font-semibold transition disabled:opacity-60 ${current === p.key ? "bg-white text-ink" : "bg-white/10 hover:bg-white/20"}`}
                    >
                      {busy === p.key ? "…" : p.label}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <button onClick={() => { logout(); window.location.assign("/"); }} disabled={!user || busy !== null} className="mt-2 w-full rounded-xl px-3 py-1.5 text-xs text-white/70 hover:bg-white/10 disabled:opacity-40">
            Sign out
          </button>
          {error && <p className="mt-2 text-xs text-red-300">{error}</p>}
        </div>
      )}
    </div>
  );
}
