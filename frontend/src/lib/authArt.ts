import { getAllEvents, getLiveFests } from "./api";
import { isUpcoming } from "./format";

export interface ArtTile { id: number; title: string; image: string | null; category: string | null; kind: "fest" | "event" }

/** Real fests and upcoming events, as pictures for the sign-in and sign-up pages. */
export async function authArt(): Promise<{ tiles: ArtTile[]; liveFests: number }> {
  const [fests, events] = await Promise.all([getLiveFests(), getAllEvents()]);
  const tiles: ArtTile[] = [
    ...(fests ?? []).map((f) => ({ id: f.id, title: f.name, image: f.banner_url, category: "Fest", kind: "fest" as const })),
    ...(events ?? []).filter(isUpcoming).map((e) => ({ id: e.id, title: e.title, image: e.image_url, category: e.category, kind: "event" as const })),
  ].slice(0, 18);
  return { tiles, liveFests: (fests ?? []).length };
}
