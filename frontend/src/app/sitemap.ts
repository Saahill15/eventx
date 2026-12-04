import type { MetadataRoute } from "next";
import { SITE_URL, getAllEvents, getLiveFests } from "@/lib/api";

export const revalidate = 1800;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [fests, events] = await Promise.all([getLiveFests(), getAllEvents()]);
  const now = new Date();
  // Past events stay listed for 30 days (people search for results and photos), then drop out
  const cutoff = new Date(now.getTime() - 30 * 86_400_000).toISOString().slice(0, 10);
  return [
    { url: SITE_URL, lastModified: now, changeFrequency: "daily", priority: 1 },
    { url: `${SITE_URL}/fests`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/events`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/llms.txt`, lastModified: now, changeFrequency: "daily", priority: 0.3 },
    ...(fests ?? []).map((f) => ({ url: `${SITE_URL}/fests/${f.slug}`, lastModified: now, changeFrequency: "daily" as const, priority: 0.8 })),
    ...(events ?? []).filter((e) => !e.cancelled && e.date.slice(0, 10) >= cutoff)
      .map((e) => ({ url: `${SITE_URL}/events/${e.id}`, lastModified: now, changeFrequency: "daily" as const, priority: 0.6 })),
  ];
}
