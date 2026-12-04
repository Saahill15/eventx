import { AdminRegistrations } from "@/components/admin/AdminLists";

type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function Page({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams;
  const initial = Object.fromEntries(Object.entries(sp).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  return <AdminRegistrations key={JSON.stringify(initial)} initial={initial} />;
}
