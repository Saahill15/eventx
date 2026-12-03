import type { Metadata } from "next";
import { DelegatePassPage } from "@/components/DelegatePass";

export const metadata: Metadata = { title: "Your fest pass", robots: { index: false } };

export default async function VisitingPass({ params }: { params: Promise<{ slug: string; code: string }> }) {
  const { slug, code } = await params;
  return <DelegatePassPage slug={slug} code={code} />;
}
