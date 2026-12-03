import type { Metadata } from "next";
import { getColleges, getLiveFests } from "@/lib/api";
import { FestExplorer } from "@/components/FestExplorer";
import { EmptyState } from "@/components/ui/bits";
import { PageHeader } from "@/components/ui/PageHeader";

export const metadata: Metadata = { title: "College fests", description: "Every college fest on HiveOut, with events, schedules and registration." };
export const revalidate = 30;

export default async function FestsPage({ searchParams }: { searchParams: Promise<{ college?: string }> }) {
  const { college } = await searchParams;
  const [fests, colleges] = await Promise.all([getLiveFests(), getColleges()]);
  const initialCollege = college && /^\d+$/.test(college) ? Number(college) : undefined;
  return (
    <>
      <PageHeader title="College fests" photo="Fest" lede="Every live fest on HiveOut. Open one for its full line-up, venues and your free pass." />
      <div className="wrap mt-8 pb-4 sm:mt-10">
        {fests === null ? <EmptyState title="We could not load fests" body="Please check your connection and try again in a moment." /> : <FestExplorer fests={fests} colleges={colleges ?? []} initialCollege={initialCollege} />}
      </div>
    </>
  );
}
