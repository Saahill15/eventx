"use client";

import type { FestEvent } from "@/lib/types";
import { GateScanner } from "@/components/gate/GateScanner";

/** The gate inside a committee workspace. On the day, volunteers use the gate page, which also opens without internet. */
export function GateTab({ slug, events, canUndo }: { slug: string; events: FestEvent[]; canUndo: boolean }) {
  return (
    <div className="space-y-4">
      <p className="max-w-2xl text-sm text-mute">
        On the fest day, use the <a href={`/gate?fest=${encodeURIComponent(slug)}`} className="font-semibold text-ink underline underline-offset-4">gate page</a>. Add it to your home screen and it opens even without internet.
      </p>
      <GateScanner slug={slug} events={events} canUndo={canUndo} />
    </div>
  );
}
