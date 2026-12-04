"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { api } from "@/lib/api";

type Banner = { text: string; link: string; tone: "info" | "warn" | "ok" };

const TONES: Record<Banner["tone"], string> = {
  info: "bg-[#26356f] text-white",
  warn: "bg-amber-100 text-amber-950",
  ok: "bg-emerald-100 text-emerald-950",
};

// Remember a dismissal against the banner's exact words, so a new message shows again
const keyFor = (b: Banner) => `hiveout-banner:${b.text}|${b.link}`;

/** The line admins can put over every public page (Admin, Settings and health). */
export function SiteBanner() {
  const [banner, setBanner] = useState<Banner | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  // Tell the fixed top bar (and anything sticky) how tall the banner is, so they sit below it
  useEffect(() => {
    const root = document.documentElement;
    const el = ref.current;
    if (!banner || !el) { root.style.setProperty("--banner-h", "0px"); return; }
    const set = () => root.style.setProperty("--banner-h", `${el.offsetHeight}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => { ro.disconnect(); root.style.setProperty("--banner-h", "0px"); };
  }, [banner]);

  useEffect(() => {
    let live = true;
    api<{ banner: Banner | null }>("/api/site")
      .then((s) => {
        if (!live || !s.banner) return;
        try { if (localStorage.getItem(keyFor(s.banner))) return; } catch { /* private mode */ }
        setBanner(s.banner);
      })
      .catch(() => {});
    return () => { live = false; };
  }, []);

  if (!banner) return null;
  const close = () => {
    try { localStorage.setItem(keyFor(banner), "1"); } catch { /* private mode */ }
    setBanner(null);
  };
  const external = banner.link.startsWith("http");
  return (
    <div ref={ref} role="status" className={`fixed inset-x-0 top-0 z-[60] px-10 py-2.5 text-center text-[14px] ${TONES[banner.tone] ?? TONES.info}`}>
      <span>{banner.text}</span>
      {banner.link && (
        external
          ? <a href={banner.link} target="_blank" rel="noopener noreferrer" className="ml-2 font-semibold underline underline-offset-2">Find out more</a>
          : <Link href={banner.link} className="ml-2 font-semibold underline underline-offset-2">Find out more</Link>
      )}
      <button type="button" onClick={close} aria-label="Hide this message" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 opacity-70 hover:opacity-100">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
