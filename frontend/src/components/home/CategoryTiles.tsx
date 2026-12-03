import Link from "next/link";
import { CalendarDays, CalendarRange, IndianRupee, PartyPopper, Sun } from "lucide-react";

const PHOTO = (id: string) => `https://images.unsplash.com/photo-${id}?w=480&q=70&auto=format&fit=crop`;

// Stock photos stand in for each category until fests bring their own artwork
const PHOTOS: Record<string, string> = {
  Music: "1470229722913-7c0e2dbbafd3",
  Cultural: "1508700929628-666bc8bd84ea",
  Dance: "1508700929628-666bc8bd84ea",
  Technical: "1504384308090-c894fdcc538d",
  Technology: "1518770660439-4636190af475",
  Sports: "1546519638-68e109498ffc",
  Athletics: "1461896836934-ffe607ba8211",
  Gaming: "1542751371-adc38448a05e",
  Design: "1513364776144-60967b0f800f",
  Art: "1513364776144-60967b0f800f",
  Business: "1540575467063-178a50c2df87",
  Finance: "1556761175-4b46a572b786",
  Literary: "1481627834876-b7833e8f5570",
  Education: "1524178232363-1fb2b075b655",
  Workshops: "1531058020387-3be344556be6",
};
const FALLBACK = "1533174072545-7a4b6ad7a6c3";

/** The usual fest categories, shown even before any event uses them so the row never looks thin */
export const CORE = ["Music", "Cultural", "Technical", "Sports", "Gaming", "Design", "Business", "Literary"];

/** Picture tiles for each category. Categories with events on come first and show how many. */
export function CategoryTiles({ counts }: { counts: Record<string, number> }) {
  const names = Array.from(new Set([...Object.keys(counts), ...CORE]))
    .sort((a, b) => (counts[b] ?? 0) - (counts[a] ?? 0) || CORE.indexOf(a) - CORE.indexOf(b))
    .slice(0, 8);
  return (
    <ul className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto scroll-px-4 px-4 pb-2 sm:-mx-6 sm:scroll-px-6 sm:px-6 lg:mx-0 lg:grid lg:grid-cols-8 lg:gap-4 lg:overflow-visible lg:px-0 lg:pb-0">
      {names.map((name) => {
        const n = counts[name] ?? 0;
        return (
          <li key={name} className="w-[34vw] max-w-[9.5rem] shrink-0 snap-start lg:w-auto lg:max-w-none">
            <Link href={`/events?category=${encodeURIComponent(name)}`} className="group relative block aspect-[3/4] overflow-hidden rounded-2xl bg-wash ring-1 ring-line focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={PHOTO(PHOTOS[name] ?? FALLBACK)} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
              <span className="absolute inset-0 bg-gradient-to-t from-ink/85 via-ink/20 to-transparent transition group-hover:from-brand-deep/90" />
              <span className="absolute inset-x-3 bottom-3">
                <span className="block font-display text-lg font-semibold leading-tight text-white">{name}</span>
                <span className="mt-0.5 block text-xs font-medium text-white/80">{n > 0 ? `${n} event${n === 1 ? "" : "s"}` : "Explore"}</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

const WHEN = [
  { label: "Today", href: "/events?when=today", icon: Sun },
  { label: "Tomorrow", href: "/events?when=tomorrow", icon: CalendarDays },
  { label: "This weekend", href: "/events?when=weekend", icon: PartyPopper },
  { label: "This week", href: "/events?when=week", icon: CalendarRange },
  { label: "Free entry", href: "/events?free=1", icon: IndianRupee },
];

/** One-tap date and price filters that open the events page already filtered */
export function QuickFilters() {
  return (
    <nav aria-label="Quick filters" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
      {WHEN.map(({ label, href, icon: Icon }) => (
        <Link key={label} href={href} className="flex h-10 shrink-0 items-center gap-2 rounded-full bg-white px-4 text-sm font-medium text-ink ring-1 ring-line transition hover:bg-tint hover:text-brand hover:ring-transparent active:scale-[0.97]">
          <Icon className="h-4 w-4 text-brand" /> {label}
        </Link>
      ))}
    </nav>
  );
}
