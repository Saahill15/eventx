import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, CalendarDays, Clock, MapPin, Tag } from "lucide-react";
import { getColleges, getEventById, getFestBySlug, getFestEvents } from "@/lib/api";
import { JsonLd } from "@/components/JsonLd";
import { breadcrumbLd, eventLd, eventSummary } from "@/lib/seo";
import { formatDay, formatLongDay, formatTime, mapsLink, priceLabel, startOfToday } from "@/lib/format";
import { PosterArt, PosterCard, SafeImg } from "@/components/Poster";
import { stockPhoto } from "@/lib/stock";
import { RegisterPanel } from "@/components/RegisterPanel";
import { ShareButtons } from "@/components/ShareButtons";
import { TicketShell } from "@/components/TicketShell";
import { FadeUp, Reveal } from "@/components/motion";

type Props = { params: Promise<{ id: string }> };
export const revalidate = 30;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const e = await getEventById(id);
  if (!e) return { title: "Event not found" };
  const description = eventSummary(e);
  const title = e.fest_name ? `${e.title} at ${e.fest_name}` : e.title;
  return {
    title, description,
    alternates: { canonical: `/events/${e.id}` },
    openGraph: { title, description, type: "website", url: `/events/${e.id}` },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function EventPage({ params }: Props) {
  const { id } = await params;
  const event = await getEventById(id);
  if (!event) notFound();

  const [festEvents, fest] = event.fest_slug ? await Promise.all([getFestEvents(event.fest_slug), getFestBySlug(event.fest_slug)]) : [null, null];
  const college = fest ? (await getColleges())?.find((c) => c.id === fest.college_id) : null;
  const crumbs = [{ name: "Home", path: "/" }, ...(fest ? [{ name: "College fests", path: "/fests" }, { name: fest.name, path: `/fests/${fest.slug}` }] : [{ name: "Events", path: "/events" }]), { name: event.title, path: `/events/${event.id}` }];
  const more = (festEvents ?? []).filter((e) => e.id !== event.id).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 8);
  const spanDays = event.span_days ?? 1;
  const lastDay = spanDays > 1 ? new Date(new Date(event.date).getTime() + (spanDays - 1) * 86_400_000).toISOString() : event.date;
  const hasEnded = new Date(lastDay) < startOfToday();
  const dateText = spanDays > 1 ? `${formatDay(event.date)} to ${formatDay(lastDay)}` : formatLongDay(event.date);
  const facts = [
    { icon: CalendarDays, label: spanDays > 1 ? `Dates (${spanDays} days)` : "Date", value: dateText },
    ...(event.time ? [{ icon: Clock, label: spanDays > 1 ? "Time, every day" : "Time", value: formatTime(event.time) + (event.end_time ? `–${formatTime(event.end_time)}` : "") }] : []),
    ...(event.location ? [{ icon: MapPin, label: "Venue", value: event.location }] : []),
    { icon: Tag, label: "Price", value: priceLabel(event) },
    ...(event.coordinator_name ? [{ icon: Tag, label: "Contact", value: [event.coordinator_name, event.coordinator_phone].filter(Boolean).join(" · ") }] : []),
    ...(event.requires_registration && event.registration_state === "scheduled" && event.registration_opens_on ? [{ icon: Clock, label: "Registration opens", value: formatLongDay(`${event.registration_opens_on}T00:00:00`) }] : []),
    ...(event.requires_registration && event.registration_state === "not_open" ? [{ icon: Clock, label: "Registration", value: "Not open yet" }] : []),
    ...(event.requires_registration && event.registration_deadline ? [{ icon: Clock, label: "Register by", value: formatLongDay(event.registration_deadline) }] : []),
  ];

  const keyFacts = [
    { icon: CalendarDays, label: "When", value: dateText + (event.time ? ` · ${formatTime(event.time)}${event.end_time ? `–${formatTime(event.end_time)}` : ""}` : "") },
    { icon: MapPin, label: "Where", value: event.location ?? "Venue to be announced" },
    { icon: Tag, label: "Price", value: priceLabel(event) },
  ];

  return (
    <>
      <JsonLd data={[eventLd(event, { fest, college }), breadcrumbLd(crumbs)]} />
      {/* The band: the event's picture blurred wide behind its poster, title and the three things people look for */}
      <section className="relative overflow-hidden bg-ink text-white">
        <div className="absolute inset-0 scale-110 opacity-60 blur-2xl"><PosterArt id={event.id} title="" image={event.image_url} category={event.category} eager /></div>
        <div className="absolute inset-0 bg-gradient-to-b from-ink/40 via-ink/70 to-ink" />
        <div className="wrap relative grid gap-8 py-10 sm:py-14 md:grid-cols-[17rem_minmax(0,1fr)] md:items-end lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-12">
          <FadeUp><div className="mx-auto aspect-[4/5] w-56 overflow-hidden rounded-[1.25rem] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.7)] ring-1 ring-white/15 sm:w-64 md:mx-0 md:w-full"><PosterArt id={event.id} title={event.title} image={event.image_url} category={event.category} eager /></div></FadeUp>
          <FadeUp delay={0.06} className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {event.category && <span className="rounded-full bg-white/15 px-3 py-1 text-sm font-semibold ring-1 ring-white/25 backdrop-blur">{event.category}</span>}
              {event.cancelled && <span className="rounded-full bg-red-600 px-3 py-1 text-sm font-semibold">Cancelled</span>}
              {event.fest_slug && <p className="text-white/75">Part of <Link href={`/fests/${event.fest_slug}`} className="font-semibold text-white underline-offset-4 hover:underline">{event.fest_name}</Link>{event.college_name ? ` · ${event.college_name}` : ""}</p>}
            </div>
            <h1 className="mt-4 text-balance font-display text-[2.6rem] font-semibold leading-[0.98] sm:text-6xl lg:text-7xl">{event.title}</h1>
            <dl className="mt-7 grid gap-4 sm:grid-cols-3">
              {keyFacts.map(({ icon: Icon, label, value }) => (
                <div key={label} className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/12 ring-1 ring-white/20"><Icon className="h-4 w-4" /></span>
                  <div className="min-w-0"><dt className="text-xs font-medium uppercase tracking-wide text-white/60">{label}</dt><dd className="font-semibold leading-snug">{value}{label === "Where" && event.location && <a href={mapsLink(event.location, event.college_name)} target="_blank" rel="noopener noreferrer" className="ml-2 text-sm font-medium text-brand-soft underline underline-offset-2">Map</a>}</dd></div>
                </div>
              ))}
            </dl>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              {!event.cancelled && !hasEnded && <a href="#ticket" className="inline-flex items-center rounded-full bg-white px-7 py-3.5 font-semibold text-brand transition hover:bg-tint lg:hidden">{event.requires_registration ? "Register" : "Get details"}</a>}
              <ShareButtons tone="indigo" title={event.title} calendar={{ title: event.title, date: event.date, time: event.time, location: event.location, description: event.description }} />
            </div>
          </FadeUp>
        </div>
      </section>

    <div className="wrap pt-10 sm:pt-14">
      <div className="grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_400px]">
        {/* The ticket: beside the details on desktop, first on phones */}
        <aside id="ticket" className="scroll-mt-24 lg:sticky lg:top-24 lg:order-2 lg:self-start">
          <FadeUp delay={0.1}>
            <TicketShell head={<div><p className="text-sm font-semibold text-brand">Your ticket</p><p className="mt-1 line-clamp-2 font-display text-2xl font-semibold leading-tight">{event.title}</p><p className="mt-1 text-sm text-mute">{formatLongDay(event.date)}{event.time ? ` · ${formatTime(event.time)}` : ""}</p></div>}>
              <RegisterPanel event={event} hasEnded={hasEnded} />
            </TicketShell>
          </FadeUp>
          {event.fest_slug && (
            <Link href={`/fests/${event.fest_slug}`} className="group relative mt-5 block h-40 overflow-hidden rounded-[1.5rem] bg-brand text-white shadow-[var(--shadow-card)]">
              <SafeImg src={fest?.banner_url} fallback={stockPhoto("Fest", 900, event.fest_id ?? undefined)} className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-105" />
              <span className="absolute inset-0 bg-gradient-to-t from-ink/90 via-ink/40 to-ink/10" />
              <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-5">
                <span className="min-w-0"><span className="block text-xs font-bold uppercase tracking-wide text-brand-soft">Part of</span><span className="block truncate font-display text-2xl font-semibold">{event.fest_name}</span>{fest?.event_count ? <span className="block text-sm text-white/75">{fest.event_count} {fest.event_count === 1 ? "event" : "events"} · see the full line-up</span> : null}</span>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-brand transition group-hover:translate-x-0.5"><ArrowRight className="h-4 w-4" /></span>
              </span>
            </Link>
          )}
        </aside>

        <div className="min-w-0 space-y-14 lg:order-1">
          <Reveal>
            <section aria-labelledby="about-h">
              <h2 id="about-h" className="font-display text-[2rem] font-semibold leading-tight text-ink sm:text-[2.6rem]">About this event</h2>
              {event.description ? <p className="mt-3 max-w-[68ch] whitespace-pre-line text-lg leading-relaxed text-ink/80">{event.description}</p> : <p className="mt-3 text-mute">The organisers have not added a description yet.</p>}
              {event.cancelled && <p role="status" className="mt-6 rounded-2xl bg-red-50 px-5 py-4 font-semibold text-red-700">This event has been cancelled.{event.cancel_reason ? ` ${event.cancel_reason}` : ""}</p>}
              {event.extra_sections && event.extra_sections.length > 0 && (
                <div className="mt-8 grid gap-4 sm:grid-cols-2">
                  {event.extra_sections.map((s) => <div key={s.title} className="rounded-[1.25rem] bg-white p-5 ring-1 ring-line"><h3 className="font-display text-lg font-semibold">{s.title}</h3><p className="mt-2 whitespace-pre-line text-mute">{s.body}</p></div>)}
                </div>
              )}
            </section>
          </Reveal>
          <Reveal>
            <section aria-labelledby="details-h">
              <h2 id="details-h" className="font-display text-[2rem] font-semibold leading-tight text-ink sm:text-[2.6rem]">Good to know</h2>
              <dl className="mt-5 grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
                {facts.map(({ icon: Icon, label, value }) => (
                  <div key={label} className="flex items-start gap-4 rounded-[1.25rem] bg-white p-5 ring-1 ring-line">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-tint text-brand"><Icon className="h-5 w-5" /></span>
                    <div className="min-w-0"><dt className="text-sm text-mute">{label}</dt><dd className="mt-0.5 font-semibold leading-snug text-ink">{value}</dd></div>
                  </div>
                ))}
              </dl>
            </section>
          </Reveal>
        </div>
      </div>

      {more.length > 0 && (
        <Reveal>
          <section aria-labelledby="more-h" className="mt-20">
            <div className="mb-6 flex items-end justify-between gap-4">
              <h2 id="more-h" className="font-display text-[2rem] font-semibold leading-tight text-ink sm:text-[2.6rem]">More from {event.fest_name}</h2>
              <Link href={`/fests/${event.fest_slug}`} className="mb-1 inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-brand hover:underline">Full line-up <ArrowRight className="h-4 w-4" /></Link>
            </div>
            <div className="grid grid-cols-2 gap-4 sm:gap-5 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">{more.map((e) => <PosterCard key={e.id} event={e} />)}</div>
          </section>
        </Reveal>
      )}
    </div>
    </>
  );
}
