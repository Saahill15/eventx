import type { Metadata } from "next";
import { CertificateCheckPage } from "@/components/CertificateView";

export const metadata: Metadata = { title: "Check a certificate", robots: { index: false } };

export default async function CertificatePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <CertificateCheckPage code={code} />;
}
