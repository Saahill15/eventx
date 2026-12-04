import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, ArrowUpRight, Building2, CalendarDays, MapPin, Ticket } from "lucide-react";
import { stockPhoto } from "@/lib/stock";
import { getColleges, getContingentInfo, getFestBySlug, getFestEvents, getFestSponsors, getFestAnnouncements, getLeaderboard } from "@/lib/api";
import { mapsLink } from "@/lib/format";
import { HeroMedia } from "@/components/home/Spotlight";
import { EntryPassPanel } from "@/components/EntryPassPanel";
import { FestProgramme } from "@/components/FestProgramme";
import { Sponsors } from "@/components/Sponsors";
import { Leaderboard } from "@/components/Leaderboard";
import { ShareButtons } from "@/components/ShareButtons";
import { FadeUp, Reveal } from "@/components/motion";
import { JsonLd } from "@/components/JsonLd";
import { breadcrumbLd, faqLd, festFaq, festLd, festSummary } from "@/lib/seo";

type Props = { params: Promise<{ slug: string }> };
export const revalidate = 30;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const [f, events, colleges] = await Promise.all([getFestBySlug(slug), getFestEvents(slug), getColleges()]);
  if (!f) return { title: "Fest not found", robots: { index: false } };
  const college = colleges?.find((c) => c.id === f.college_id);
  const description = festSummary(f, college, events);
  const title = college ? `${f.name}, ${college.name}: events, dates and free pass` : `${f.name}: events, dates and free pass`;
  return {
    title, description,
    alternates: { canonical: `/fests/${f.slug}` },
    keywords: [f.name, `${f.name} ${new Date().getFullYear()}`, college?.name, "college fest", college?.area ? `college fests in ${college.area.split(",").pop()?.trim()}` : null].filter(Boolean) as string[],
    openGraph: { title: f.name, description, type: "website", url: `/fests/${f.slug}` },
    twitter: { card: "summary_large_image", title: f.name, description },
    // A fest still being prepared is only visible to its team; keep it out of search until it is live
    robots: f.status === "live" ? undefined : { index: false, follow: false },
  };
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
  const updates = (await getFestAnnouncements(slug)) ?? [];
  if (!fest) notFound();
  const college = colleges?.find((c) => c.id === fest.college_id);
  // The fest's own dates, stretched if an event falls outside them; events alone only when the fest has none
  const declared = fest.start_date ? [fest.start_date, fest.end_date ?? fest.start_date] : [];
  const dates = range([...declared, ...(events ?? []).map((e) => e.date)]);
  const comingSoon = !dates && !!fest.dates_tba;
  const faq = festFaq(fest, college, events);
  const venues = Array.from(new Set((events ?? []).map((e) => e.location).filter(Boolean) as string[]));
  const sections = [
    ...(updates.length > 0 ? [{ id: "updates", label: "Updates" }] : []),
    { id: "lineup", label: "Line-up" },
    ...(fest.description || fest.extra_sections?.length ? [{ id: "about", label: "About" }] : []),
    ...(board ? [{ id: "leaderboard", label: "Leaderboard" }] : []),
    ...(sponsors && sponsors.length > 0 ? [{ id: "sponsors", label: "Sponsors" }] : []),
    { id: "venues", label: "Venues" },
    { id: "faq", label: "FAQ" },
    ...(fest.status === "live" ? [{ id: "pass", label: "Pass" }] : []),
  ];

  return (
    <>
      {fest.status === "live" && <JsonLd data={[festLd(fest, college, events), breadcrumbLd([{ name: "Home", path: "/" }, { name: "College fests", path: "/fests" }, { name: fest.name, path: `/fests/${fest.slug}` }]), faqLd(faq)]} />}
      {/* The fest's own picture, or its promo video, fills the top of the page */}
      <section className="relative flex h-[72svh] min-h-[500px] max-h-[760px] items-end overflow-hidden bg-ink text-white">
        <HeroMedia image={fest.banner_url} video={fest.promo_video_url} />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-ink/85 via-ink/40 to-transparent" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink via-ink/25 to-transparent" />
        <div className="wrap relative flex w-full flex-col gap-6 pb-10 sm:pb-14 lg:flex-row lg:items-end lg:justify-between">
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

      {/* A bar of the page's sections that stays under the header while you scroll */}
      <nav aria-label="On this page" className="sticky top-[var(--chrome-h)] z-30 border-b border-line bg-white/95 backdrop-blur-md">
        <div className="wrap flex h-14 items-center justify-between gap-4">
          <ul className="no-scrollbar -mx-1 flex min-w-0 items-center gap-1 overflow-x-auto">
            {sections.map((x) => <li key={x.id} className="shrink-0"><a href={`#${x.id}`} className="block rounded-full px-4 py-2 text-sm font-semibold text-mute transition hover:bg-tint hover:text-brand">{x.label}</a></li>)}
          </ul>
          {fest.status === "live" && <a href="#pass" className="hidden shrink-0 items-center gap-2 rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-lift sm:inline-flex"><Ticket className="h-4 w-4" />Get your pass</a>}
        </div>
      </nav>

      <div className="wrap mt-10 grid grid-cols-1 gap-x-12 gap-y-12 sm:mt-14 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0 space-y-16">
          {updates.length > 0 && (
            <Reveal>
              <section id="updates" className="scroll-mt-36" aria-labelledby="updates-h">
                <h2 id="updates-h" className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">Updates from the fest</h2>
                <ol className="mt-6 space-y-3">
                  {updates.slice(0, 5).map((a) => (
                    <li key={a.id} className="rounded-[1.25rem] bg-white p-5 ring-1 ring-line">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                        <h3 className="font-semibold">{a.title}</h3>
                        <time dateTime={a.created_at} className="text-sm text-mute">{new Date(a.created_at.endsWith("Z") || a.created_at.includes("+") ? a.created_at : `${a.created_at}Z`).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })}</time>
                      </div>
                      {a.event_title && <p className="mt-0.5 text-sm font-medium text-brand">{a.event_title}</p>}
                      <p className="mt-2 whitespace-pre-line leading-relaxed text-ink/80">{a.body}</p>
                    </li>
                  ))}
                </ol>
              </section>
            </Reveal>
          )}
          <Reveal>{events === null ? <div id="lineup" className="rounded-[1.5rem] bg-white p-10 text-mute ring-1 ring-line">We could not load the line-up right now.</div> : events.length === 0 && comingSoon ? (
            <section id="lineup" className="scroll-mt-36 relative overflow-hidden rounded-[1.5rem] bg-ink p-10 text-white">
              <p className="font-display text-3xl font-semibold">Dates coming soon</p>
              <p className="mt-2 max-w-md text-white/75">The committee has not fixed the dates yet. The line-up appears here once they do. Get your free pass and you will see it first.</p>
            </section>
          ) : <FestProgramme events={events} startDate={fest.start_date} daysCount={fest.days_count} title="Line-up" />}</Reveal>

          {(fest.description || (fest.extra_sections && fest.extra_sections.length > 0)) && (
            <Reveal>
              <section id="about" className="scroll-mt-36" aria-labelledby="about-h">
                <h2 id="about-h" className="font-display text-[2rem] font-semibold leading-tight text-ink sm:text-[2.6rem]">About {fest.name}</h2>
                {fest.description && <p className="mt-4 max-w-[68ch] whitespace-pre-line text-lg leading-relaxed text-ink/80 sm:text-xl">{fest.description}</p>}
                {fest.extra_sections && fest.extra_sections.length > 0 && (
                  <div className="mt-8 grid gap-4 sm:grid-cols-2">
                    {fest.extra_sections.map((s) => <div key={s.title} className="rounded-[1.25rem] bg-white p-6 ring-1 ring-line"><h3 className="font-display text-xl font-semibold text-ink">{s.title}</h3><p className="mt-2 whitespace-pre-line text-mute">{s.body}</p></div>)}
                  </div>
                )}
              </section>
            </Reveal>
          )}

          {board && <Reveal><div id="leaderboard" className="scroll-mt-36"><Leaderboard board={board} festName={fest.name} /></div></Reveal>}

          {sponsors && sponsors.length > 0 && <Reveal><div id="sponsors" className="scroll-mt-36"><Sponsors sponsors={sponsors} festName={fest.name} /></div></Reveal>}

          <Reveal>
            <section id="faq" className="scroll-mt-36" aria-labelledby="faq-h">
              <h2 id="faq-h" className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">{fest.name}: questions and answers</h2>
              <dl className="mt-6 divide-y divide-line rounded-[1.5rem] bg-white ring-1 ring-line">
                {faq.map(({ q, a }) => (
                  <div key={q} className="p-5 sm:p-6">
                    <dt className="font-semibold text-ink">{q}</dt>
                    <dd className="mt-1.5 leading-relaxed text-ink/75">{a}</dd>
                  </div>
                ))}
              </dl>
            </section>
          </Reveal>

          {visiting?.enabled && (
            <Reveal>
              <section aria-label="For other colleges" className="relative overflow-hidden rounded-[1.5rem] bg-ink text-white">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={stockPhoto("Cultural", 1400)} alt="" referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full object-cover opacity-45" />
                <div className="absolute inset-0 bg-gradient-to-r from-ink via-ink/75 to-ink/20" />
                <div className="relative flex flex-wrap items-end justify-between gap-6 p-8 sm:p-10">
                  <div className="max-w-xl">
                    <p className="text-sm font-semibold text-brand-soft">For other colleges</p>
                    <h2 className="mt-1 font-display text-3xl font-semibold leading-tight">Bring your college to {fest.name}</h2>
                    <p className="mt-2 text-white/75">{visiting.registration_open ? `Lead your college's ${visiting.term.toLowerCase()}: register it, add your people and get your code.` : `Registration for ${visiting.term.toLowerCase()}s is not open right now.`}</p>
                  </div>
                  {visiting.registration_open && <Link href={`/fests/${fest.slug}/contingent`} className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 font-semibold text-brand transition hover:bg-tint">Register your college <ArrowRight className="h-4 w-4" /></Link>}
                </div>
              </section>
            </Reveal>
          )}
        </div>

        {/* The pass and where it all happens, kept in view on desktop */}
        <aside className="space-y-5 lg:sticky lg:top-36 lg:self-start">
          <EntryPassPanel slug={fest.slug} name={fest.name} isLive={fest.status === "live"} image={fest.banner_url} dates={dates ?? (comingSoon ? "Dates coming soon" : null)} />
          <section id="venues" className="scroll-mt-36 rounded-[1.5rem] bg-white p-6 ring-1 ring-line" aria-labelledby="venues-h">
            <h2 id="venues-h" className="font-display text-2xl font-semibold text-ink">Where it happens</h2>
            {(college || fest.campus_address) && <p className="mt-1 text-mute">{fest.campus_address ?? `${college?.name}${college?.area ? `, ${college.area}` : ""}`}</p>}
            {venues.length === 0 ? <p className="mt-4 text-sm text-mute">Venues are announced with the line-up.</p> : (
              <ul className="mt-4 space-y-2">{venues.map((v) => <li key={v} className="flex items-center gap-3 rounded-xl bg-fog px-3 py-2.5"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-brand ring-1 ring-line"><MapPin className="h-4 w-4" /></span><span className="min-w-0 truncate font-medium text-ink">{v}</span></li>)}</ul>
            )}
            {(fest.map_url || fest.campus_address || fest.instagram_url || fest.website_url) && (
              <div className="mt-5 flex flex-wrap gap-2">
                {(fest.map_url || fest.campus_address) && <a href={fest.map_url || mapsLink(fest.campus_address ?? "")} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-tint px-4 py-2 text-sm font-semibold text-brand transition hover:bg-brand hover:text-white"><MapPin className="h-4 w-4" />Open in maps</a>}
                {fest.instagram_url && <a href={fest.instagram_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold text-ink ring-1 ring-line transition hover:bg-fog">Instagram <ArrowUpRight className="h-3.5 w-3.5" /></a>}
                {fest.website_url && <a href={fest.website_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold text-ink ring-1 ring-line transition hover:bg-fog">Website <ArrowUpRight className="h-3.5 w-3.5" /></a>}
              </div>
            )}
          </section>
        </aside>
      </div>
    </>
  );
}
