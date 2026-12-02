import type { Metadata } from "next";
import { GatePage } from "@/components/gate/GatePage";

export const metadata: Metadata = { title: "Gate", manifest: "/gate.webmanifest", robots: { index: false, follow: false } };

export default function Page() {
  return <GatePage />;
}
