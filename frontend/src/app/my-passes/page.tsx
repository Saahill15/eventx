import type { Metadata } from "next";
import { MyPasses } from "@/components/MyPasses";
import { RequireLogin } from "@/components/RequireLogin";
import { PageHeader } from "@/components/ui/PageHeader";

export const metadata: Metadata = { title: "My passes", robots: { index: false } };

export default function MyPassesPage() {
  return (
    <RequireLogin adminTo="/admin">
      <PageHeader title="My passes" lede="Show the QR code at the gate. Tap it to fill your screen." photo="Fest">
        <MyPasses />
      </PageHeader>
    </RequireLogin>
  );
}
