import Link from "next/link";
import type { College } from "@/lib/types";

const initials = (name: string) => name.replace(/[^A-Za-z ]/g, "").split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

/** Round college badges in a row, like the artists row on District. Opens that college's fests. */
export function CollegeCircles({ colleges }: { colleges: College[] }) {
  return (
    <section aria-label="Colleges on HiveOut">
      <h2 className="font-display text-2xl font-semibold text-ink sm:text-[1.75rem]">Browse by campus</h2>
      <div className="no-scrollbar -mx-4 mt-4 flex gap-5 overflow-x-auto px-4 pb-2 pt-1 sm:mx-0 sm:px-0">
        {colleges.map((c) => (
          <Link key={c.id} href={`/fests?college=${c.id}`} className="group flex w-24 shrink-0 flex-col items-center gap-3 text-center">
            <span className="flex h-20 w-20 items-center justify-center rounded-full bg-white font-display text-2xl font-semibold text-brand ring-1 ring-line transition group-hover:-translate-y-1 group-hover:bg-brand group-hover:text-white group-hover:ring-brand">{initials(c.name)}</span>
            <span className="text-sm font-semibold leading-tight">{c.name}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
