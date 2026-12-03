import Link from "next/link";
import type { College } from "@/lib/types";

/**
 * The colleges on HiveOut as two slow rows of big names drifting in opposite directions. Each name opens that
 * college's fests. Pauses on hover and stands still for reduced motion.
 */
export function CampusMarquee({ colleges }: { colleges: College[] }) {
  const half = Math.ceil(colleges.length / 2);
  const rows = [colleges.slice(0, half), colleges.slice(half).length ? colleges.slice(half) : colleges.slice(0, half)];
  return (
    <section aria-labelledby="campus-h" className="mt-20 overflow-hidden border-y border-line bg-white py-12 sm:mt-28 sm:py-16">
      <div className="mx-auto mb-8 flex max-w-[1240px] items-end justify-between gap-4 px-4 sm:px-6">
        <div>
          <h2 id="campus-h" className="font-display text-[1.75rem] font-semibold leading-tight text-ink sm:text-[2.25rem]">Campuses on HiveOut</h2>
          <p className="mt-1 text-mute">Tap a college to see its fests.</p>
        </div>
        <Link href="/fests" className="mb-1 shrink-0 text-sm font-semibold text-brand hover:underline">All fests</Link>
      </div>
      <div className="space-y-3">
        {rows.map((row, r) => (
          <div key={r} className="marquee flex overflow-hidden">
            <ul className={`marquee-track flex shrink-0 items-center gap-3 pr-3 ${r === 1 ? "[animation-direction:reverse]" : ""}`} style={{ animationDuration: `${Math.max(30, row.length * 7)}s` }}>
              {[...row, ...row, ...row, ...row].map((c, i) => (
                <li key={`${c.id}-${i}`} aria-hidden={i >= row.length}>
                  <Link href={`/fests?college=${c.id}`} tabIndex={i >= row.length ? -1 : undefined}
                    className={`group flex items-center gap-3 whitespace-nowrap rounded-full px-6 py-3 font-display text-2xl font-semibold transition sm:text-4xl ${r === 0 ? "bg-tint text-brand hover:bg-brand hover:text-white" : "text-ink ring-1 ring-line hover:bg-ink hover:text-white"}`}>
                    {c.name}
                    {c.event_count > 0 && <span className={`rounded-full px-2 py-0.5 font-sans text-xs font-semibold ${r === 0 ? "bg-white text-brand" : "bg-tint text-brand"}`}>{c.event_count} event{c.event_count === 1 ? "" : "s"}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
