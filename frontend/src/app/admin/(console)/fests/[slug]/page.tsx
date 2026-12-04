import { AdminFestDetail } from "@/components/admin/AdminFests";

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <AdminFestDetail slug={slug} />;
}
