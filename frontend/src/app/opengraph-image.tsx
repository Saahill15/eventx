import { ogCard, ogSize } from "@/lib/og";

export const size = ogSize;
export const contentType = "image/png";
export const alt = "HiveOut: every college fest in one place";

export default function Image() {
  return ogCard({ eyebrow: "HiveOut", title: "Every college fest in one place", line1: "Find fests, get a free QR pass, register for events.", line2: "Free for students and colleges" });
}
