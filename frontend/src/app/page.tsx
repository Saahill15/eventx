import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { SITE_SUMMARY, organizationLd, websiteLd } from "@/lib/seo";
import { ArrowRight } from "lucide-react";
import { getAllEvents, getColleges, getLiveFests } from "@/lib/api";
import type { Fest, FestEvent } from "@/lib/types";
import { formatDay, formatTime, isUpcoming } from "@/lib/format";
import { stockPhoto } from "@/lib/stock";
import { Reveal } from "@/components/motion";
import { Spotlight, type SpotlightItem } from "@/components/home/Spotlight";
import { QuickFilters } from "@/components/home/CategoryTiles";
import { WeekPicker } from "@/components/home/WeekPicker";
import { VibeExplorer } from "@/components/home/VibeExplorer";
import { CampusMarquee } from "@/components/home/CampusMarquee";
import { FestPoster } from "@/components/FestPoster";
import { InlineSearch } from "@/components/shell/SearchPalette";

export const revalidate = 30;
export const metadata: Metadata = {
  title: { absolute: "HiveOut: college fests in India, events and free entry passes" },
  description: SITE_SUMMARY,
  alternates: { canonical: "/" },
};

const short = (d: string) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const span = (dates: string[]) => {
  if (dates.length === 0) return null;
  const s = [...dates].sort();
  return s[0].slice(0, 10) === s[s.length - 1].slice(0, 10) ? short(s[0]) : `${short(s[0])} – ${short(s[s.length - 1])}`;
};

/** Fests with a promo video lead the spotlight, then fests with artwork, soonest first; events with artwork fill in. */
function spotlight(fests: Fest[], upcoming: FestEvent[], collegeName: (id: number | null) => string | null): SpotlightItem[] {
  const next = (f: Fest) => upcoming.find((e) => e.fest_id === f.id)?.date ?? f.start_date ?? "9999";
  const festItems = fests.filter((f) => f.banner_url || f.promo_video_url)
    .sort((a, b) => Number(!!b.promo_video_url) - Number(!!a.promo_video_url) || next(a).localeCompare(next(b)))
    .map((f): SpotlightItem => {
      const own = upcoming.filter((e) => e.fest_id === f.id).map((e) => e.date);
      const college = collegeName(f.college_id);
      return {
        key: `f${f.id}`, href: `/fests/${f.slug}`, image: f.banner_url, video: f.promo_video_url, title: f.name, blurb: f.tagline,
        kicker: college ? `College fest · ${college}` : "College fest",
        when: span(own) ?? (f.start_date ? span([f.start_date, f.end_date ?? f.start_date]) : f.dates_tba ? "Dates coming soon" : null),
        where: f.campus_address ?? college,
        count: f.event_count > 0 ? `${f.event_count} event${f.event_count === 1 ? "" : "s"}` : null,
        cta: "Get your pass",
      };
    });
  const eventItems = upcoming.filter((e) => e.image_url).map((e): SpotlightItem => ({
    key: `e${e.id}`, href: `/events/${e.id}`, image: e.image_url, title: e.title,
    kicker: [e.category ?? "Event", e.fest_name].filter(Boolean).join(" · "),
    when: `${formatDay(e.date)}${e.time ? `, ${formatTime(e.time)}` : ""}`, where: e.location, cta: "See the event",
  }));
  return [...festItems.slice(0, 4), ...eventItems].slice(0, 5);
}

export default async function Home() {
  const [fests, events, colleges] = await Promise.all([getLiveFests(), getAllEvents(), getColleges()]);
  const collegeName = (id: number | null) => colleges?.find((c) => c.id === id)?.name ?? null;
  const upcoming = (events ?? []).filter((e) => isUpcoming(e) && !e.cancelled).sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "").localeCompare(b.time ?? ""));

  // Fests with artwork and a line-up first, so the showcase opens strong
  const festList = [...(fests ?? [])].sort((a, b) => Number(!!b.promo_video_url) - Number(!!a.promo_video_url) || Number(!!b.banner_url) - Number(!!a.banner_url) || b.event_count - a.event_count);

  return (
    <>
      <JsonLd data={[organizationLd(), websiteLd()]} />
      <Spotlight items={spotlight(fests ?? [], upcoming, collegeName)} />

      <div className="wrap">
        {/* The finder floats over the bottom of the spotlight */}
        <div className="relative z-10 -mt-14 rounded-[1.5rem] bg-white p-3 shadow-[var(--shadow-pop)] ring-1 ring-line sm:p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="min-w-0 lg:w-[26rem] lg:shrink-0"><InlineSearch size="lg" placeholder="Search fests, events, venues" /></div>
            <div className="min-w-0 lg:flex-1"><QuickFilters /></div>
          </div>
        </div>

        {upcoming.length > 0 ? (
          <Section title="On this week" sub="Pick a day and see its line-up." id="week-h" href="/events" link="All events">
            <WeekPicker events={upcoming.slice(0, 40)} />
          </Section>
        ) : (
          <div className="mt-16 rounded-[1.5rem] bg-white px-6 py-14 text-center text-mute ring-1 ring-line">Nothing on just yet. New events land here the moment fests publish them.</div>
        )}

        {festList.length > 0 && (
          <Section title="Fests to watch" sub="Full line-ups, venues and passes, all in one place." id="fests-h" href="/fests" link="All fests">
            <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4 lg:grid-rows-2 2xl:grid-cols-6 2xl:grid-rows-1">
              <div className="col-span-2 lg:row-span-2 2xl:row-span-1"><FestPoster fest={festList[0]} college={collegeName(festList[0].college_id)} size="lg" /></div>
              {festList.slice(1, 5).map((f) => <FestPoster key={f.id} fest={f} college={collegeName(f.college_id)} />)}
            </div>
          </Section>
        )}
      </div>

      <VibeExplorer events={upcoming} />
      {colleges && colleges.length > 0 && <CampusMarquee colleges={colleges} />}

      <div className="wrap">
        <Reveal>
          <section className="relative mt-20 overflow-hidden rounded-[1.75rem] bg-ink sm:mt-28">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={stockPhoto("Fest", 1600)} alt="" loading="lazy" referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full object-cover opacity-60" />
            <div className="absolute inset-0 bg-gradient-to-r from-ink/95 via-ink/70 to-ink/20" />
            <div className="relative flex flex-col gap-6 p-8 sm:p-12 lg:flex-row lg:items-end lg:justify-between lg:p-16">
              <div className="max-w-xl text-white">
                <p className="text-sm font-semibold text-brand-soft">For fest committees</p>
                <h2 className="mt-2 text-balance font-display text-4xl font-semibold leading-[1.02] sm:text-5xl">Bring your fest to HiveOut</h2>
                <p className="mt-4 text-lg text-white/75">Publish events, sell passes, scan at the gate even offline, and run your team and budget from one dashboard. Free for committees.</p>
              </div>
              <Link href="/dashboard" className="inline-flex h-13 shrink-0 items-center gap-2 self-start rounded-full bg-white px-7 py-3.5 font-semibold text-brand transition hover:bg-tint lg:self-auto">Host your fest <ArrowRight className="h-4 w-4" /></Link>
            </div>
          </section>
        </Reveal>
      </div>
    </>
  );
}

function Head({ title, sub, id, href, link }: { title: string; sub?: string; id: string; href?: string; link?: string }) {
  return (
    <div className="mb-6 flex items-end justify-between gap-4">
      <div>
        <h2 id={id} className="font-display text-[1.75rem] font-semibold leading-tight text-ink sm:text-[2.25rem]">{title}</h2>
        {sub && <p className="mt-1 text-mute">{sub}</p>}
      </div>
      {href && <Link href={href} className="mb-1 flex shrink-0 items-center gap-1 text-sm font-semibold text-brand hover:underline">{link} <ArrowRight className="h-3.5 w-3.5" /></Link>}
    </div>
  );
}

function Section({ title, sub, id, href, link, children }: { title: string; sub?: string; id: string; href?: string; link?: string; children: React.ReactNode }) {
  return (
    <Reveal>
      <section className="pt-16 sm:pt-20" aria-labelledby={id}>
        <Head title={title} sub={sub} id={id} href={href} link={link} />
        {children}
      </section>
    </Reveal>
  );
}
