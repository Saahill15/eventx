/** Plain-text guides for AI assistants (https://llmstxt.org): what HiveOut is, and the facts of every live fest. */
import { SITE_URL, getAllEvents, getColleges, getFestEvents, getLiveFests } from "./api";
import { SITE_SUMMARY, eventWhen, festFaq, festSummary, priceText } from "./seo";

const today = () => new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);

const ABOUT = `## How HiveOut works

- Entry to every fest is with a free HiveOut pass: a QR code in My passes, scanned at the gate.
- Students register for events on the event's page. Some events are walk-in, some need registration, some are paid (in Indian rupees) and some have a lower price for verified students.
- Students verify with a college email or by uploading a college ID; verification lasts a year.
- Fest committees list their fest, which the HiveOut team reviews before it goes live.
- All times are Indian Standard Time.`;

export async function llmsIndex() {
  const [fests, colleges] = await Promise.all([getLiveFests(), getColleges()]);
  const lines = await Promise.all((fests ?? []).map(async (f) => {
    const c = colleges?.find((x) => x.id === f.college_id);
    return `- [${f.name}](${SITE_URL}/fests/${f.slug}): ${festSummary(f, c, await getFestEvents(f.slug))}`;
  }));
  return `# HiveOut

> ${SITE_SUMMARY}

${ABOUT}

## Pages

- [College fests](${SITE_URL}/fests): every live fest
- [Events](${SITE_URL}/events): every upcoming event, filterable by day, category and free entry
- [Full details](${SITE_URL}/llms-full.txt): every live fest with its dates, venue and events, as plain text

## Live fests

${lines.join("\n") || "No fests are live right now."}
`;
}

export async function llmsFull() {
  const [fests, colleges, cityEvents] = await Promise.all([getLiveFests(), getColleges(), getAllEvents()]);
  const from = today();
  const blocks = await Promise.all((fests ?? []).map(async (f) => {
    const c = colleges?.find((x) => x.id === f.college_id);
    const events = ((await getFestEvents(f.slug)) ?? []).filter((e) => !e.cancelled).sort((a, b) => (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? "")));
    const ev = events.map((e) => `- [${e.title}](${SITE_URL}/events/${e.id}): ${eventWhen(e)}${e.location ? `, ${e.location}` : ""}. ${priceText(e)}. ${e.requires_registration ? "Registration required." : "Walk-in."}`);
    const faq = festFaq(f, c, events).map(({ q, a }) => `**${q}** ${a}`);
    return `## ${f.name}

${festSummary(f, c, events)}

- Page: ${SITE_URL}/fests/${f.slug}
${c ? `- College: ${c.name}${c.area ? `, ${c.area}` : ""}\n` : ""}${f.campus_address ? `- Address: ${f.campus_address}\n` : ""}${f.website_url ? `- Website: ${f.website_url}\n` : ""}${f.instagram_url ? `- Instagram: ${f.instagram_url}\n` : ""}
${f.description ? `${f.description}\n\n` : ""}### Events

${ev.join("\n") || "The line-up has not been announced yet."}

### Questions

${faq.join("\n\n")}
`;
  }));
  const city = (cityEvents ?? []).filter((e) => e.event_type === "city" && !e.cancelled && e.date.slice(0, 10) >= from)
    .map((e) => `- [${e.title}](${SITE_URL}/events/${e.id}): ${eventWhen(e)}${e.location ? `, ${e.location}` : ""}. ${priceText(e)}.`);
  return `# HiveOut: full details

> ${SITE_SUMMARY}

Generated ${from}. Facts come straight from each fest's own listing on HiveOut.

${ABOUT}

${blocks.join("\n") || "No fests are live right now.\n"}
${city.length ? `## Other events in the city\n\n${city.join("\n")}\n` : ""}`;
}
