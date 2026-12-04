import { AdminAnnouncements } from "@/components/admin/AdminPlatform";

type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function Page({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams;
  const initial = Object.fromEntries(Object.entries(sp).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  return <AdminAnnouncements key={JSON.stringify(initial)} initial={initial} />;
}
