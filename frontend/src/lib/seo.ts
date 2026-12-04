/**
 * Search and answer-engine helpers: schema.org structured data (JSON-LD) and plain factual summaries of fests and
 * events. The same facts feed page descriptions, the JSON-LD and /llms.txt, so every reader gets one consistent answer.
 */
import { SITE_URL, mediaSrc } from "./api";
import type { College, Fest, FestEvent } from "./types";

export const SITE_NAME = "HiveOut";
export const SITE_SUMMARY =
  "HiveOut is a free platform for college fests in India. Students find fests, get a free QR entry pass, register for events and walk in by scanning the pass at the gate. Fest committees use it to publish their line-up, take registrations and payments, run the gate and issue certificates.";
const IST = "+05:30";

export const abs = (path: string) => (path.startsWith("http") ? path : `${SITE_URL}${path.startsWith("/") ? "" : "/"}${path}`);
const img = (url: string | null | undefined) => { const u = mediaSrc(url); return u ? abs(u) : undefined; };

/** "2026-12-18T00:00:00" + "09:00" -> "2026-12-18T09:00:00+05:30" (event times are local wall-clock in India). */
export function isoAt(date: string, time?: string | null) {
  const day = date.slice(0, 10);
  return time ? `${day}T${time}:00${IST}` : day;
}
const addDays = (date: string, n: number) => {
  const d = new Date(`${date.slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export const longDay = (date: string) => new Date(`${date.slice(0, 10)}T00:00:00`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const shortDay = (date: string) => new Date(`${date.slice(0, 10)}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
const clock = (t: string) => { const [h, m] = t.split(":").map(Number); return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`; };

export function festSpan(fest: Fest, events: FestEvent[] | null | undefined): { start: string; end: string } | null {
  const days = [fest.start_date, fest.end_date, ...(events ?? []).filter((e) => !e.cancelled).map((e) => e.date)].filter(Boolean).map((d) => (d as string).slice(0, 10)).sort();
  return days.length ? { start: days[0], end: days[days.length - 1] } : null;
}

export const priceText = (e: FestEvent) =>
  e.is_free || !e.price ? "Free" : `₹${e.price}${e.student_price ? ` (₹${e.student_price} for verified students)` : ""}`;

export function eventWhen(e: FestEvent) {
  const span = e.span_days ?? 1;
  const days = span > 1 ? `${shortDay(e.date)} to ${shortDay(addDays(e.date, span - 1))}` : longDay(e.date);
  return `${days}${e.time ? `, ${clock(e.time)}${e.end_time ? ` to ${clock(e.end_time)}` : ""}` : ""}`;
}

/** One sentence a search snippet or an assistant can quote as-is. */
export function festSummary(fest: Fest, college: College | null | undefined, events: FestEvent[] | null | undefined) {
  const span = festSpan(fest, events);
  const where = [college?.name, college?.area].filter(Boolean).join(", ");
  const n = (events ?? []).filter((e) => !e.cancelled).length;
  const when = span ? (span.start === span.end ? `on ${shortDay(span.start)}` : `from ${shortDay(span.start)} to ${shortDay(span.end)}`) : fest.dates_tba ? "(dates to be announced)" : "";
  return [
    `${fest.name} is a college fest${where ? ` at ${where}` : ""}${when ? ` ${when}` : ""}.`,
    fest.tagline ? `${fest.tagline.replace(/\.$/, "")}.` : "",
    n ? `${n} event${n === 1 ? "" : "s"}.` : "",
    "Entry is with a free HiveOut pass.",
  ].filter(Boolean).join(" ");
}

export function eventSummary(e: FestEvent) {
  return [
    `${e.title}${e.fest_name ? `, part of ${e.fest_name},` : ""} is on ${eventWhen(e)}${e.location ? ` at ${e.location}` : ""}.`,
    `Price: ${priceText(e)}.`,
    e.requires_registration ? "Registration on HiveOut is required." : "No registration needed.",
    e.cancelled ? "This event has been cancelled." : "",
  ].filter(Boolean).join(" ");
}

// ── JSON-LD ─────────────────────────────────────────────────────────────────

type Thing = Record<string, unknown>;

export const organizationLd = (): Thing => ({
  "@context": "https://schema.org", "@type": "Organization", "@id": `${SITE_URL}/#org`,
  name: SITE_NAME, url: SITE_URL, logo: abs("/logo.png"), description: SITE_SUMMARY, areaServed: "IN",
});

export const websiteLd = (): Thing => ({
  "@context": "https://schema.org", "@type": "WebSite", "@id": `${SITE_URL}/#site`, name: SITE_NAME, url: SITE_URL,
  publisher: { "@id": `${SITE_URL}/#org` }, inLanguage: "en-IN",
  potentialAction: { "@type": "SearchAction", target: { "@type": "EntryPoint", urlTemplate: `${SITE_URL}/events?q={search_term_string}` }, "query-input": "required name=search_term_string" },
});

export const breadcrumbLd = (items: { name: string; path: string }[]): Thing => ({
  "@context": "https://schema.org", "@type": "BreadcrumbList",
  itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: abs(it.path) })),
});

export const faqLd = (qa: { q: string; a: string }[]): Thing => ({
  "@context": "https://schema.org", "@type": "FAQPage",
  mainEntity: qa.map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
});

function place(name: string | null | undefined, address: string | null | undefined, college?: College | null): Thing | undefined {
  const label = name || college?.name;
  if (!label && !address) return undefined;
  return {
    "@type": "Place", name: label ?? address,
    address: { "@type": "PostalAddress", streetAddress: address ?? undefined, addressLocality: college?.area ?? undefined, addressCountry: "IN" },
  };
}

function offer(e: FestEvent, url: string): Thing {
  const free = e.is_free || !e.price;
  return {
    "@type": "Offer", url, priceCurrency: "INR", price: free ? 0 : e.price,
    availability: e.cancelled ? "https://schema.org/SoldOut" : "https://schema.org/InStock",
  };
}

export function eventLd(e: FestEvent, opts: { fest?: Fest | null; college?: College | null; nested?: boolean } = {}): Thing {
  const url = abs(`/events/${e.id}`);
  const span = e.span_days ?? 1;
  const endDay = span > 1 ? addDays(e.date, span - 1) : e.date;
  return {
    ...(opts.nested ? {} : { "@context": "https://schema.org" }),
    "@type": "Event", "@id": `${url}#event`, name: e.title, url,
    description: e.description || eventSummary(e),
    startDate: isoAt(e.date, e.time),
    endDate: isoAt(endDay, e.end_time ?? (span > 1 ? null : e.time)),
    eventStatus: e.cancelled ? "https://schema.org/EventCancelled" : "https://schema.org/EventScheduled",
    eventAttendanceMode: /online|virtual/i.test(e.location ?? "") ? "https://schema.org/OnlineEventAttendanceMode" : "https://schema.org/OfflineEventAttendanceMode",
    location: place(e.location, opts.fest?.campus_address, opts.college),
    image: img(e.image_url) ?? img(opts.fest?.banner_url),
    isAccessibleForFree: e.is_free || !e.price,
    offers: offer(e, url),
    organizer: opts.fest ? { "@type": "Organization", name: opts.college ? `${opts.fest.name}, ${opts.college.name}` : opts.fest.name, url: abs(`/fests/${opts.fest.slug}`) } : { "@id": `${SITE_URL}/#org` },
    ...(opts.fest && !opts.nested ? { superEvent: { "@type": "Festival", "@id": `${abs(`/fests/${opts.fest.slug}`)}#fest`, name: opts.fest.name, url: abs(`/fests/${opts.fest.slug}`) } } : {}),
  };
}

export function festLd(fest: Fest, college: College | null | undefined, events: FestEvent[] | null | undefined): Thing {
  const url = abs(`/fests/${fest.slug}`);
  const span = festSpan(fest, events);
  const list = (events ?? []).filter((e) => !e.cancelled);
  return {
    "@context": "https://schema.org", "@type": "Festival", "@id": `${url}#fest`, name: fest.name, url,
    description: fest.description || festSummary(fest, college, events),
    ...(span ? { startDate: span.start, endDate: span.end } : {}),
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    location: place(college?.name, fest.campus_address, college),
    image: img(fest.banner_url),
    isAccessibleForFree: true,
    offers: { "@type": "Offer", name: "Fest entry pass", url, price: 0, priceCurrency: "INR", availability: "https://schema.org/InStock" },
    organizer: { "@type": "Organization", name: college ? `${fest.name} committee, ${college.name}` : `${fest.name} committee`, url, ...(fest.instagram_url || fest.website_url ? { sameAs: [fest.website_url, fest.instagram_url].filter(Boolean) } : {}) },
    ...(list.length ? { subEvent: list.slice(0, 50).map((e) => eventLd(e, { fest, college, nested: true })) } : {}),
  };
}

/** Questions people (and assistants) ask about a fest, answered from its own data. */
export function festFaq(fest: Fest, college: College | null | undefined, events: FestEvent[] | null | undefined) {
  const span = festSpan(fest, events);
  const list = (events ?? []).filter((e) => !e.cancelled);
  const paid = list.filter((e) => !e.is_free && e.price);
  const needReg = list.filter((e) => e.requires_registration);
  const qa: { q: string; a: string }[] = [];
  qa.push({
    q: `When is ${fest.name}?`,
    a: span ? (span.start === span.end ? `${fest.name} is on ${longDay(span.start)}.` : `${fest.name} runs from ${longDay(span.start)} to ${longDay(span.end)}.`) : "The dates have not been announced yet. Get the free pass to be told first.",
  });
  const addr = fest.campus_address && college && fest.campus_address.toLowerCase().includes(college.name.toLowerCase()) ? fest.campus_address : [college?.name, fest.campus_address ?? college?.area].filter(Boolean).join(", ");
  if (addr) qa.push({ q: `Where is ${fest.name} held?`, a: `At ${addr}.` });
  qa.push({ q: `How do I get into ${fest.name}?`, a: `Get the free entry pass on this page with a HiveOut account. It is a QR code in My passes that volunteers scan at the gate.` });
  qa.push({
    q: `Is ${fest.name} free?`,
    a: paid.length ? `Entry is free. ${paid.length} of ${list.length} events charge a fee, shown on each event, and some have a lower price for verified students.` : "Yes. Entry and every listed event are free.",
  });
  if (list.length) qa.push({
    q: `How do I register for events at ${fest.name}?`,
    a: !needReg.length ? "No registration is needed: every event is walk-in with the entry pass."
      : needReg.length === list.length ? `Get the entry pass first, then open an event and press Register. Every event needs registration.`
      : `Get the entry pass first, then open an event and press Register. ${needReg.length} of ${list.length} events need registration; the rest are walk-in with the pass.`,
  });
  return qa;
}
