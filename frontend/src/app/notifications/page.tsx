import type { Metadata } from "next";
import { RequireLogin } from "@/components/RequireLogin";
import { NotificationCentre } from "@/components/notifications/NotificationCentre";

export const metadata: Metadata = { title: "Notifications", robots: { index: false } };

export default function NotificationsPage() {
  return (
    <RequireLogin>
      <div className="wrap pt-10 sm:pt-14">
        <h1 className="font-display text-4xl font-semibold leading-tight sm:text-5xl">Notifications</h1>
        <p className="mt-2 max-w-xl text-mute">Everything about your passes, events, fests and committee work, in one place.</p>
        <div className="mt-8">
          <NotificationCentre />
        </div>
      </div>
    </RequireLogin>
  );
}
