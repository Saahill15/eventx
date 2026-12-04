"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { BadgeCheck, CalendarClock, CalendarDays, ClipboardCheck, CreditCard, History, IdCard, Inbox, Landmark, LayoutDashboard, Link2, ListChecks, Megaphone, PartyPopper, Send, Settings2, ShieldAlert, Users, UsersRound } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { AdminOverview } from "@/lib/types";
import { Button } from "@/components/ui/Button";
import { AdminProfileMenu } from "@/components/shell/AdminProfileMenu";
import { PageHeader, WorkspaceShell, type NavGroup } from "@/components/shell/WorkspaceShell";
import { CountsContext, RefreshCountsContext } from "./shared";

const ic = "h-4 w-4 shrink-0";
type Page = { href: string; label: string; title: string; blurb: string; icon: React.ReactNode; key: string; badge?: keyof AdminOverview };

const SECTIONS: { id: string; label?: string; pages: Page[] }[] = [
  { id: "main", pages: [{ href: "/admin", label: "Dashboard", title: "Dashboard", blurb: "", icon: <LayoutDashboard className={ic} />, key: "d" }] },
  { id: "review", label: "Review", pages: [
    { href: "/admin/reviews", label: "Fest reviews", title: "Fest reviews", blurb: "Check submitted fests before they can go live.", icon: <ClipboardCheck className={ic} />, key: "r", badge: "fests_in_review" },
    { href: "/admin/verifications", label: "Student proofs", title: "Student proofs", blurb: "Approve or reject uploaded student IDs.", icon: <BadgeCheck className={ic} />, key: "s", badge: "verifications_pending" },
    { href: "/admin/city", label: "City events", title: "City events", blurb: "Standalone events waiting for approval.", icon: <CalendarClock className={ic} />, key: "c", badge: "city_events_pending" },
  ] },
  { id: "platform", label: "Platform", pages: [
    { href: "/admin/fests", label: "Fests", title: "Fests", blurb: "Every fest: put it live or take it offline, change its director, or open its workspace with full control.", icon: <PartyPopper className={ic} />, key: "f" },
    { href: "/admin/events", label: "Events", title: "Events", blurb: "Every event on HiveOut: approve, cancel with refunds, bring back or delete.", icon: <CalendarDays className={ic} />, key: "e" },
    { href: "/admin/users", label: "People", title: "People", blurb: "Accounts, roles, organiser access, student status, messages and data requests.", icon: <Users className={ic} />, key: "u" },
    { href: "/admin/colleges", label: "Colleges", title: "Colleges", blurb: "Partnerships and coordinator details.", icon: <Landmark className={ic} />, key: "l" },
  ] },
  { id: "activity", label: "Activity", pages: [
    { href: "/admin/passes", label: "Passes", title: "Entry passes", blurb: "Every pass: block a misused one or clear a gate scan made by mistake.", icon: <IdCard className={ic} />, key: "p" },
    { href: "/admin/registrations", label: "Registrations", title: "Registrations", blurb: "Approve, take people off events, or record payments made at the desk.", icon: <ListChecks className={ic} />, key: "t" },
    { href: "/admin/payments", label: "Payments", title: "Payments", blurb: "All money across fests: check a payment with the service, or refund it.", icon: <CreditCard className={ic} />, key: "m" },
    { href: "/admin/contingents", label: "Visiting colleges", title: "Visiting colleges", blurb: "Colleges sending a team to a fest.", icon: <UsersRound className={ic} />, key: "v" },
  ] },
  { id: "talk", label: "Messages", pages: [
    { href: "/admin/broadcast", label: "Send a message", title: "Send a message", blurb: "Tell everyone, a group, or one fest's pass holders or team.", icon: <Send className={ic} />, key: "b" },
    { href: "/admin/announcements", label: "Announcements", title: "Fest announcements", blurb: "Everything fest teams have announced. Take down anything that should not be there.", icon: <Megaphone className={ic} />, key: "a" },
    { href: "/admin/notices", label: "Notices sent", title: "Notices sent", blurb: "Every notification HiveOut sent, to check someone was told.", icon: <Inbox className={ic} />, key: "n" },
    { href: "/admin/short-links", label: "Short links", title: "Short links", blurb: "Short names fests and events have claimed.", icon: <Link2 className={ic} />, key: "k" },
  ] },
  { id: "system", label: "System", pages: [
    { href: "/admin/system", label: "Settings and health", title: "Settings and health", blurb: "Site banner, pause switches, and whether email, payments and reminders are working.", icon: <Settings2 className={ic} />, key: "y" },
    { href: "/admin/audit", label: "Admin log", title: "Admin log", blurb: "Every change made by an admin: who, what and when.", icon: <History className={ic} />, key: "o" },
    { href: "/admin/security", label: "Sign-in log", title: "Sign-in log", blurb: "Every attempt to sign in, successful or not: who, from where, and what happened.", icon: <ShieldAlert className={ic} />, key: "g" },
  ] },
];
const ALL = SECTIONS.flatMap((s) => s.pages);

export function AdminShell({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [counts, setCounts] = useState<AdminOverview | null>(null);
  const isAdmin = user?.role === "admin";

  // Badges and the dashboard share these numbers; refresh them when the admin moves between sections or acts on something
  const refresh = useCallback(() => { api<AdminOverview>("/api/admin/overview").then(setCounts).catch(() => {}); }, []);
  useEffect(() => { if (isAdmin) refresh(); }, [isAdmin, pathname, refresh]);

  // Keyboard: press "g" and then a page's letter to jump (g d dashboard, g f fests, g u people, g m payments ...)
  useEffect(() => {
    let armed = 0;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey || ["INPUT", "TEXTAREA", "SELECT"].includes(el?.tagName ?? "") || el?.isContentEditable) return;
      if (e.key === "g") { armed = Date.now(); return; }
      if (armed && Date.now() - armed < 1200) {
        const hit = ALL.find((i) => i.key === e.key);
        armed = 0;
        if (hit) router.push(hit.href);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  if (user && !isAdmin) {
    return <div className="mx-auto max-w-md px-6 py-20 text-center"><p className="text-mute">This page is for HiveOut admins.</p><Button href="/" className="mt-6" variant="outline">Back to home</Button></div>;
  }

  const current = ALL.find((i) => (i.href === "/admin" ? pathname === "/admin" : pathname.startsWith(i.href))) ?? ALL[0];
  const groups: NavGroup[] = SECTIONS.map((s) => ({
    id: s.id, label: s.label,
    items: s.pages.map((p) => ({ href: p.href, label: p.label, icon: p.icon, badge: p.badge && counts ? counts[p.badge] : 0, exact: p.href === "/admin" })),
  }));

  return (
    <RefreshCountsContext.Provider value={refresh}>
      <CountsContext.Provider value={counts}>
        <WorkspaceShell brand="HiveOut" role="Admin" groups={groups} crumbs={pathname === current.href ? [{ label: "Admin", href: "/admin" }, { label: current.title }] : [{ label: "Admin", href: "/admin" }, { label: current.title, href: current.href }, { label: decodeURIComponent(pathname.slice(current.href.length + 1)) }]} signOutTo="/admin/login" menu={<AdminProfileMenu />}>
          {current.href !== "/admin" && pathname === current.href && <PageHeader title={current.title} sub={current.blurb} />}
          {children}
        </WorkspaceShell>
      </CountsContext.Provider>
    </RefreshCountsContext.Provider>
  );
}
