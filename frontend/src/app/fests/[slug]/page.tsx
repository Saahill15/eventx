import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Building2, CalendarDays, MapPin, Ticket } from "lucide-react";
import { getColleges, getContingentInfo, getFestBySlug, getFestEvents, getFestSponsors, getLeaderboard } from "@/lib/api";
import { mapsLink } from "@/lib/format";
import { HeroMedia } from "@/components/home/Spotlight";
import { EntryPassPanel } from "@/components/EntryPassPanel";
import { FestProgramme } from "@/components/FestProgramme";
import { Sponsors } from "@/components/Sponsors";
import { Leaderboard } from "@/components/Leaderboard";
import { ShareButtons } from "@/components/ShareButtons";
import { FadeUp, Reveal } from "@/components/motion";

type Props = { params: Promise<{ slug: string }> };
export const revalidate = 30;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const f = await getFestBySlug(slug);
  if (!f) return { title: "Fest not found" };
  const description = f.tagline ?? `Events, schedule and registration for ${f.name} on HiveOut.`;
  return { title: f.name, description, openGraph: { title: f.name, description, type: "website" } };
}

const range = (dates: string[]) => {
  if (dates.length === 0) return null;
  const s = [...dates].sort();
  const f = (d: string) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "long" });
  return s[0].slice(0, 10) === s[s.length - 1].slice(0, 10) ? f(s[0]) : `${f(s[0])} to ${f(s[s.length - 1])}`;
};

export default async function FestPage({ params }: Props) {
  const { slug } = await params;
  const [fest, events, colleges, visiting, sponsors, board] = await Promise.all([getFestBySlug(slug), getFestEvents(slug), getColleges(), getContingentInfo(slug), getFestSponsors(slug), getLeaderboard(slug)]);
  if (!fest) notFound();
  const college = colleges?.find((c) => c.id === fest.college_id);
  const eventDates = range((events ?? []).map((e) => e.date));
  const festDates = fest.start_date ? range([fest.start_date, fest.end_date ?? fest.start_date]) : null;
  const comingSoon = !eventDates && !festDates && !!fest.dates_tba;
  const dates = eventDates ?? festDates;
  const venues = Array.from(new Set((events ?? []).map((e) => e.location).filter(Boolean) as string[]));

  return (
    <>
      {/* The fest's own picture, or its promo video, fills the top of the page */}
      <section className="relative flex h-[72svh] min-h-[500px] max-h-[760px] items-end overflow-hidden bg-ink text-white">
        <HeroMedia image={fest.banner_url} video={fest.promo_video_url} />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-ink/85 via-ink/40 to-transparent" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink via-ink/25 to-transparent" />
        <div className="relative mx-auto flex w-full max-w-[1240px] flex-col gap-6 px-4 pb-10 sm:px-6 sm:pb-14 lg:flex-row lg:items-end lg:justify-between">
          <FadeUp className="min-w-0 max-w-3xl">
            <p className="text-sm font-semibold text-brand-soft">College fest{college ? ` · ${college.name}` : ""}</p>
            <h1 className="mt-3 text-balance font-display text-[2.9rem] font-semibold leading-[0.95] sm:text-7xl lg:text-[5.5rem]">{fest.name}</h1>
            {fest.tagline && <p className="mt-4 max-w-xl text-lg leading-relaxed text-white/80 sm:text-xl">{fest.tagline}</p>}
            <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-[15px] font-medium text-white/90">
              {dates && <li className="flex items-center gap-2"><CalendarDays className="h-4 w-4 text-brand-soft" />{dates}</li>}
              {comingSoon && <li className="flex items-center gap-2"><CalendarDays className="h-4 w-4 text-brand-soft" />Dates coming soon</li>}
              {college && <li className="flex items-center gap-2"><Building2 className="h-4 w-4 text-brand-soft" />{college.name}{college.area ? `, ${college.area}` : ""}</li>}
              {(events ?? []).length > 0 && <li className="flex items-center gap-2"><Ticket className="h-4 w-4 text-brand-soft" />{(events ?? []).length} event{(events ?? []).length === 1 ? "" : "s"}</li>}
            </ul>
          </FadeUp>
          <FadeUp delay={0.1} className="flex flex-wrap items-center gap-3">
            {fest.status === "live" && <a href="#pass" className="inline-flex items-center gap-2 rounded-full bg-white px-7 py-3.5 font-semibold text-brand shadow-[0_12px_40px_-12px_rgba(0,0,0,0.5)] transition hover:bg-tint active:scale-[0.97]">Get your pass <Ticket className="h-4 w-4" /></a>}
            <ShareButtons tone="indigo" title={fest.name} />
          </FadeUp>
        </div>
      </section>

      <div className="mx-auto mt-10 max-w-[1240px] space-y-5 px-4 sm:px-6">
        {(fest.description || (fest.extra_sections && fest.extra_sections.length > 0)) && (
          <Reveal>
            <div className="card p-8 sm:p-10">
              {fest.description && <><h2 className="font-display text-3xl font-semibold tracking-tight">About</h2><p className="mt-4 max-w-3xl whitespace-pre-line text-lg leading-relaxed text-mute">{fest.description}</p></>}
              {fest.extra_sections && fest.extra_sections.length > 0 && (
                <div className={`grid gap-6 sm:grid-cols-2 ${fest.description ? "mt-8" : ""}`}>
                  {fest.extra_sections.map((s) => <div key={s.title} className="rounded-2xl bg-wash p-6"><h3 className="font-display text-xl font-semibold">{s.title}</h3><p className="mt-2 whitespace-pre-line text-mute">{s.body}</p></div>)}
                </div>
              )}
            </div>
          </Reveal>
        )}

        <Reveal>{events === null ? <div className="card p-10 text-mute">We could not load the programme right now.</div> : events.length === 0 && comingSoon ? <div className="card p-10 text-center"><p className="font-display text-xl font-semibold tracking-tight">Dates coming soon</p><p className="mx-auto mt-2 max-w-md text-mute">The committee has not fixed the dates yet. The programme will appear here once they do. Get your free entry pass below and you will see it first.</p></div> : <FestProgramme events={events} startDate={fest.start_date} daysCount={fest.days_count} />}</Reveal>

        {board && <Reveal><Leaderboard board={board} festName={fest.name} /></Reveal>}

        {sponsors && sponsors.length > 0 && <Reveal><Sponsors sponsors={sponsors} festName={fest.name} /></Reveal>}

        {visiting?.enabled && (
          <Reveal>
            <section className="card flex flex-wrap items-center justify-between gap-5 p-7 sm:p-9" aria-label="For other colleges">
              <div className="max-w-xl">
                <h2 className="font-display text-2xl font-semibold tracking-tight">Bring your college to {fest.name}</h2>
                <p className="mt-2 text-mute">{visiting.registration_open ? `Lead your college's ${visiting.term.toLowerCase()}: register it, add your people and get your code.` : `Registration for ${visiting.term.toLowerCase()}s is not open right now.`}</p>
              </div>
              {visiting.registration_open && <Link href={`/fests/${fest.slug}/contingent`} className="inline-flex h-11 items-center rounded-full bg-brand px-6 text-sm font-semibold text-white hover:bg-brand-lift">Register your college</Link>}
            </section>
          </Reveal>
        )}

        <div className="grid gap-5 lg:grid-cols-2">
          <Reveal><EntryPassPanel slug={fest.slug} name={fest.name} isLive={fest.status === "live"} /></Reveal>
          <Reveal>
            <div className="card h-full p-8 sm:p-10">
              <h2 className="font-display text-3xl font-semibold tracking-tight">Venues</h2>
              {venues.length === 0 ? <p className="mt-3 text-mute">Venues will be announced with the programme.</p> : (
                <ul className="mt-5 space-y-3">{venues.map((v) => <li key={v} className="flex items-center gap-3 rounded-2xl bg-wash px-4 py-3"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-chip text-chip-ink"><MapPin className="h-4 w-4" /></span><span className="font-medium">{v}</span></li>)}</ul>
              )}
              {(fest.campus_address || fest.map_url || fest.instagram_url || fest.website_url) && (
                <div className="mt-5 space-y-2 text-sm">
                  {fest.campus_address && <p className="font-medium">{fest.campus_address}</p>}
                  <p className="flex flex-wrap gap-x-5 gap-y-1 font-semibold">
                    {(fest.map_url || fest.campus_address) && <a href={fest.map_url || mapsLink(fest.campus_address ?? "")} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">Open in maps</a>}
                    {fest.instagram_url && <a href={fest.instagram_url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">Instagram</a>}
                    {fest.website_url && <a href={fest.website_url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">Website</a>}
                  </p>
                </div>
              )}
              <p className="mt-6 text-sm text-mute">Part of the <Link href="/fests" className="font-semibold text-chip-ink">HiveOut</Link> fest network.</p>
            </div>
          </Reveal>
        </div>
      </div>
    </>
  );
}
