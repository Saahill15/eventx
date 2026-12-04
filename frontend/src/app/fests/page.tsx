import type { Metadata } from "next";
import { getColleges, getLiveFests } from "@/lib/api";
import { JsonLd } from "@/components/JsonLd";
import { abs, breadcrumbLd } from "@/lib/seo";
import { FestExplorer } from "@/components/FestExplorer";
import { EmptyState } from "@/components/ui/bits";
import { PageHeader } from "@/components/ui/PageHeader";

export const metadata: Metadata = {
  title: "College fests in India: dates, events and free passes",
  description: "Every live college fest on HiveOut, with dates, venues, the full line-up of events and a free QR entry pass for each.",
  alternates: { canonical: "/fests" },
};
export const revalidate = 30;

export default async function FestsPage({ searchParams }: { searchParams: Promise<{ college?: string }> }) {
  const { college } = await searchParams;
  const [fests, colleges] = await Promise.all([getLiveFests(), getColleges()]);
  const initialCollege = college && /^\d+$/.test(college) ? Number(college) : undefined;
  return (
    <>
      <JsonLd data={[
        breadcrumbLd([{ name: "Home", path: "/" }, { name: "College fests", path: "/fests" }]),
        { "@context": "https://schema.org", "@type": "ItemList", name: "College fests on HiveOut", itemListElement: (fests ?? []).map((f, i) => ({ "@type": "ListItem", position: i + 1, url: abs(`/fests/${f.slug}`), name: f.name })) },
      ]} />
      <PageHeader title="College fests" photo="Fest" lede="Every live fest on HiveOut. Open one for its full line-up, venues and your free pass." />
      <div className="wrap mt-8 pb-4 sm:mt-10">
        {fests === null ? <EmptyState title="We could not load fests" body="Please check your connection and try again in a moment." /> : <FestExplorer fests={fests} colleges={colleges ?? []} initialCollege={initialCollege} />}
      </div>
    </>
  );
}
