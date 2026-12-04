"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { LayoutDashboard, LogOut, Menu, Search, ShieldCheck, Ticket, User as UserIcon, X } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { Fest, User } from "@/lib/types";
import { Button } from "../ui/Button";
import { NotificationBell } from "./NotificationBell";
import { InlineSearch } from "./SearchPalette";

const NAV = [
  { href: "/", label: "Home" },
  { href: "/fests", label: "College fests" },
  { href: "/events", label: "Events" },
];

/** What each kind of account sees in its menu. Admins run the platform, so they get no passes or organiser entries. */
function menuLinks(user: User, onCommittee: boolean) {
  if (user.role === "admin") return [{ href: "/admin", label: "Admin dashboard", icon: <ShieldCheck className="h-4 w-4" /> }, { href: "/profile", label: "Profile", icon: <UserIcon className="h-4 w-4" /> }];
  const links = [{ href: "/my-passes", label: "My passes", icon: <Ticket className="h-4 w-4" /> }];
  if (user.role === "organizer" || onCommittee) links.push({ href: "/dashboard", label: "Dashboard", icon: <LayoutDashboard className="h-4 w-4" /> });
  links.push({ href: "/profile", label: "Profile", icon: <UserIcon className="h-4 w-4" /> });
  return links;
}

export function TopBar() {
  const { user, loading, logout } = useAuth();
  const [onCommittee, setOnCommittee] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const [search, setSearch] = useState(false);
  const [menu, setMenu] = useState(false);
  const [sheet, setSheet] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => { setMenu(false); setSheet(false); setSearch(false); }, [pathname]);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  // A plain member only sees "Committee" once they have been added to a fest team
  useEffect(() => {
    setOnCommittee(false);
    if (user?.role !== "user") return;
    api<Fest[]>("/api/fests/mine").then((f) => setOnCommittee(f.length > 0)).catch(() => {});
  }, [user]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = ["INPUT", "TEXTAREA", "SELECT"].includes((e.target as HTMLElement)?.tagName);
      if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing)) { e.preventDefault(); onOpen(); }
    };
    const onClick = (e: MouseEvent) => { if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenu(false); };
    // On wide screens the bar is always there, so focus it; on narrow ones open it over the top bar
    const onOpen = () => { const el = document.getElementById("top-search"); if (el && el.offsetParent) el.focus(); else setSearch(true); };
    window.addEventListener("keydown", onKey);
    window.addEventListener("hiveout:search", onOpen);
    document.addEventListener("mousedown", onClick);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("hiveout:search", onOpen); document.removeEventListener("mousedown", onClick); };
  }, []);

  const active = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  // On the home page the bar floats clear over the spotlight until the visitor scrolls
  const clear = pathname === "/" && !scrolled && !sheet && !search;
  const round = `flex h-10 w-10 items-center justify-center rounded-full ring-1 transition active:scale-95 ${clear ? "text-white ring-white/30 hover:bg-white/15" : "text-ink ring-line hover:bg-tint hover:text-brand hover:ring-transparent"}`;

  return (
    <>
      <header style={{ top: "var(--banner-h)" }} className={`fixed inset-x-0 z-50 border-b transition-colors duration-300 ${clear ? "border-transparent bg-gradient-to-b from-ink/50 to-transparent" : "border-line bg-white/95 backdrop-blur-md"}`}>
        <div className="wrap relative flex h-16 items-center justify-between gap-3">
          <div className="flex items-center gap-6">
          <Link href="/" aria-label="HiveOut home" className="flex h-10 shrink-0 items-center rounded-lg transition hover:opacity-85">
            <Image src="/logo.png" alt="HiveOut" width={116} height={28} priority className={`h-[22px] w-auto max-w-none transition ${clear ? "brightness-0 invert" : ""}`} />
          </Link>

          <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
            {NAV.map((l) => (
              <Link key={l.href} href={l.href} aria-current={active(l.href) ? "page" : undefined} className={`relative rounded-full px-4 py-2 text-sm font-medium transition-colors ${clear ? (active(l.href) ? "text-white" : "text-white/75 hover:text-white") : active(l.href) ? "text-brand" : "text-mute hover:text-ink"}`}>
                {active(l.href) && <motion.span layoutId="nav-pill" className={`absolute inset-0 rounded-full ${clear ? "bg-white/15" : "bg-tint"}`} transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                <span className="relative">{l.label}</span>
              </Link>
            ))}
          </nav>
          </div>

          <div className="flex items-center gap-2">
            <div className={`hidden w-[17rem] xl:w-[22rem] ${pathname === "/" && clear ? "" : "lg:block"}`}><InlineSearch inputId="top-search" placeholder="Search fests, events, venues" menuClass="right-0 w-[min(28rem,90vw)]" /></div>
            <button onClick={() => setSearch(true)} aria-label="Search" className={`${round} ${pathname === "/" && clear ? "" : "lg:hidden"}`}><Search className="h-[18px] w-[18px]" /></button>
            {loading ? <div className="h-10 w-10" /> : user ? (
              <>
              <NotificationBell light={clear} />
              <div className="relative hidden md:block" ref={menuRef}>
                <button onClick={() => setMenu((v) => !v)} aria-haspopup="menu" aria-expanded={menu} aria-label="Account menu" className="flex h-10 w-10 items-center justify-center rounded-full bg-tint text-sm font-semibold text-brand transition hover:bg-brand hover:text-white active:scale-95">{user.name.trim().charAt(0).toUpperCase()}</button>
                <AnimatePresence>
                  {menu && (
                    <motion.div role="menu" initial={{ opacity: 0, y: -6, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6, scale: 0.96 }} transition={{ duration: 0.15 }} style={{ transformOrigin: "top right" }} className="absolute right-0 mt-2 w-60 rounded-2xl bg-white p-1.5 text-ink shadow-[var(--shadow-pop)] ring-1 ring-line">
                      <div className="px-3 py-2"><p className="truncate font-semibold">{user.name}</p><p className="truncate text-xs text-mute">{user.email}</p>{user.role !== "user" && <p className="mt-1.5 inline-block rounded-full bg-tint px-2 py-0.5 text-[11px] font-semibold text-tint-ink">{user.role === "admin" ? "Admin" : "Organiser"}</p>}</div>
                      {menuLinks(user, onCommittee).map((l) => <Item key={l.href} href={l.href} icon={l.icon}>{l.label}</Item>)}
                      <button role="menuitem" onClick={() => { logout(); router.push("/"); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-ink/80 hover:bg-ink/5"><LogOut className="h-4 w-4" /> Sign out</button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
              </>
            ) : (
              <div className="hidden items-center gap-1 md:flex">
                <Link href="/login" className={`rounded-full px-4 py-2 text-sm font-medium transition ${clear ? "text-white/85 hover:text-white" : "text-mute hover:text-brand"}`}>Sign in</Link>
                <Button href="/signup" size="sm">Join free</Button>
              </div>
            )}
            <button onClick={() => setSheet((v) => !v)} aria-label={sheet ? "Close menu" : "Open menu"} aria-expanded={sheet} className={`${round} md:hidden`}>{sheet ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}</button>
          </div>
        </div>

        {search && <div className="absolute inset-x-4 top-3 z-10 sm:inset-x-6 lg:left-auto lg:right-8 lg:w-[28rem]"><InlineSearch autoFocus onClose={() => setSearch(false)} /></div>}

        <AnimatePresence>
          {sheet && (
            <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.2 }} className="mx-3 mb-3 rounded-2xl bg-white p-2 text-ink shadow-[var(--shadow-pop)] ring-1 ring-line md:hidden">
              {NAV.map((l) => <Link key={l.href} href={l.href} className={`block rounded-xl px-4 py-3 text-base font-medium ${active(l.href) ? "bg-tint text-tint-ink" : ""}`}>{l.label}</Link>)}
              <div className="my-2 border-t border-line" />
              {user ? (
                <>
                  {menuLinks(user, onCommittee).map((l) => <Link key={l.href} href={l.href} className="block rounded-xl px-4 py-3 text-base font-medium">{l.label}</Link>)}
                  <button onClick={() => { logout(); router.push("/"); }} className="block w-full rounded-xl px-4 py-3 text-left text-base font-medium text-mute">Sign out</button>
                </>
              ) : (
                <div className="flex gap-2 p-1"><Button href="/login" variant="outline" className="flex-1">Sign in</Button><Button href="/signup" className="flex-1">Join free</Button></div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </header>
    </>
  );
}

function Item({ href, icon, children }: { href: string; icon: React.ReactNode; children: React.ReactNode }) {
  return <Link href={href} role="menuitem" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-ink/80 hover:bg-ink/5">{icon} {children}</Link>;
}
