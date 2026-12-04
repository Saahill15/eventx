import type { Metadata } from "next";
import { getAllEvents } from "@/lib/api";
import { EventExplorer } from "@/components/EventExplorer";
import { EmptyState } from "@/components/ui/bits";
import { PageHeader } from "@/components/ui/PageHeader";

export const metadata: Metadata = {
  title: "Upcoming college fest events: competitions, workshops, concerts",
  description: "Upcoming events at college fests across India on HiveOut: dates, venues, prices and registration, in one list you can filter by day, category and free entry.",
  alternates: { canonical: "/events" },
};
export const revalidate = 30;

export default async function EventsPage({ searchParams }: { searchParams: Promise<{ q?: string; category?: string; date?: string; free?: string; view?: string; when?: string }> }) {
  const sp = await searchParams;
  const events = await getAllEvents();
  return (
    <>
      <PageHeader title="All events" photo="Music" lede="Gigs, hackathons, competitions and workshops from every fest on HiveOut. Filter by day, kind or price." />
      <div className="wrap mt-8 pb-4 sm:mt-10">
        {events === null ? <EmptyState title="We could not load events" body="Please check your connection and try again in a moment." /> : (
          <EventExplorer events={events} initial={{ q: sp.q, category: sp.category, date: sp.date, free: sp.free === "1", view: sp.view, when: sp.when }} />
        )}
      </div>
    </>
  );
}
