// Stock photos (Unsplash) that stand in when a fest or event has no artwork of its own, and on category tiles.
// Each was checked by eye for its category. Replace with real fest photography as it arrives.
const ID: Record<string, string> = {
  Music: "1470229722913-7c0e2dbbafd3",
  Cultural: "1508700929628-666bc8bd84ea",
  Dance: "1508700929628-666bc8bd84ea",
  Technical: "1504384308090-c894fdcc538d",
  Technology: "1518770660439-4636190af475",
  Sports: "1546519638-68e109498ffc",
  Athletics: "1461896836934-ffe607ba8211",
  Gaming: "1542751371-adc38448a05e",
  Design: "1513364776144-60967b0f800f",
  Art: "1513364776144-60967b0f800f",
  Business: "1540575467063-178a50c2df87",
  Finance: "1556761175-4b46a572b786",
  Literary: "1481627834876-b7833e8f5570",
  Education: "1524178232363-1fb2b075b655",
  Workshops: "1531058020387-3be344556be6",
  Fest: "1533174072545-7a4b6ad7a6c3",
};

export const CORE_CATEGORIES = ["Music", "Cultural", "Technical", "Sports", "Gaming", "Design", "Business", "Literary"];

// For listings with no category: crowd, stage and campus scenes, picked by listing id so neighbours differ
const GENERIC = [ID.Fest, ID.Music, ID.Workshops, ID.Cultural, ID.Business, ID.Technical];

// Close cousins of each category, so several events of one kind side by side don't all show the same photo
const POOL: Record<string, string[]> = {
  Music: [ID.Music, ID.Fest],
  Cultural: [ID.Cultural, ID.Fest],
  Dance: [ID.Dance, ID.Fest],
  Technical: [ID.Technical, ID.Technology, ID.Workshops],
  Technology: [ID.Technology, ID.Technical],
  Education: [ID.Education, ID.Workshops],
  Workshops: [ID.Workshops, ID.Education],
  Sports: [ID.Sports, ID.Athletics],
  Athletics: [ID.Athletics, ID.Sports],
  Business: [ID.Business, ID.Finance],
  Finance: [ID.Finance, ID.Business],
};

export function stockPhoto(key: string | null | undefined, w = 800, seed?: number): string {
  const pool = key ? POOL[key] : undefined;
  const id = pool && seed !== undefined ? pool[Math.abs(seed) % pool.length]
    : (key && ID[key]) || (seed !== undefined ? GENERIC[Math.abs(seed) % GENERIC.length] : ID.Fest);
  return `https://images.unsplash.com/photo-${id}?w=${w}&q=70&auto=format&fit=crop`;
}
