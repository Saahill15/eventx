"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { savedFests, savedRoster } from "@/lib/gate";
import { EmptyState, Pill, Skeleton } from "@/components/ui/bits";
import { GateScanner } from "./GateScanner";

/** Saves this page and its files on the phone, so it opens without internet. Only in the built site: development files change constantly. */
async function keepForOffline(): Promise<boolean> {
  if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return false;
  await navigator.serviceWorker.register("/sw.js", { scope: "/gate" });
  const registration = await navigator.serviceWorker.getRegistration("/gate");
  const worker = await new Promise<ServiceWorker | null>((resolve) => {
    const w = registration?.active ?? registration?.waiting ?? registration?.installing ?? null;
    if (!w || w.state === "activated") return resolve(w);
    w.addEventListener("statechange", () => { if (w.state === "activated") resolve(w); });
  });
  if (!worker) return false;
  const loaded = performance.getEntriesByType("resource").map((e) => e.name);
  const linked = Array.from(document.querySelectorAll<HTMLScriptElement | HTMLLinkElement>("script[src], link[href]"), (el) => ("src" in el ? el.src : el.href));
  const urls = ["/gate", ...new Set([...loaded, ...linked].filter((u) => u.startsWith(window.location.origin) && u.includes("/_next/static/")))];
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = (e) => resolve(e.data === true);
    worker.postMessage({ type: "keep", urls }, [channel.port2]);
  });
}

export function GatePage() {
  const [state, setState] = useState<{ slug: string | null; signedIn: boolean; fests: { slug: string; name: string }[] } | null>(null);
  const [kept, setKept] = useState<boolean | null>(null);

  useEffect(() => {
    setState({ slug: new URLSearchParams(window.location.search).get("fest"), signedIn: !!window.localStorage.getItem("token"), fests: savedFests() });
    // Opened without internet, saving again fails, but an earlier saved copy still counts
    keepForOffline().catch(() => false).then(async (ok) => setKept(ok || !!(await window.caches?.match("/gate"))));
  }, []);

  if (!state) return <div className="mx-auto max-w-2xl px-4 pb-16"><Skeleton className="h-64" /></div>;
  const name = state.slug ? savedRoster(state.slug)?.fest_name : undefined;

  return (
    <div className="mx-auto max-w-2xl px-4 pb-16">
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <h1 className="text-[26px] leading-tight">Gate{name ? `: ${name}` : ""}</h1>
        {kept && <Pill tone="green">This page opens offline</Pill>}
        {kept === false && <Pill tone="amber">This page needs internet to open</Pill>}
      </div>
      {!state.signedIn ? (
        <EmptyState title="Sign in to work the gate" body="Sign in while you have internet, then come back to this page and download the pass list." action={<Link href="/login" className="font-semibold underline underline-offset-4">Sign in</Link>} />
      ) : state.slug ? <GateScanner slug={state.slug} /> : state.fests.length ? (
        <ul className="space-y-3">{state.fests.map((f) => <li key={f.slug}><a href={`/gate?fest=${encodeURIComponent(f.slug)}`} className="card block p-5 font-semibold">{f.name}</a></li>)}</ul>
      ) : (
        <EmptyState title="No fest saved on this phone" body="Open your fest in HiveOut, go to Gate, and follow the link to the gate page." />
      )}
    </div>
  );
}
