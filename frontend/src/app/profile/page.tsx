import type { Metadata } from "next";
import { ProfileView } from "@/components/ProfileView";
import { RequireLogin } from "@/components/RequireLogin";

export const metadata: Metadata = { title: "Profile", robots: { index: false } };

export default function ProfilePage() {
  return (
    <RequireLogin>
      <ProfileView />
    </RequireLogin>
  );
}
