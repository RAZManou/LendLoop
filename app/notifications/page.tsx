import type { Metadata } from "next";
import { SignedInGate } from "@/components/SignedInGate";
import { NotificationList } from "@/components/notifications/NotificationList";

export const metadata: Metadata = { title: "Notifications · LendLoop" };

export default function NotificationsPage() {
  return (
    <main id="main" className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="text-3xl font-bold">Notifications</h1>
      <p className="mt-2 mb-6 max-w-prose text-stone-600">Messages about your requests and loans.</p>
      <SignedInGate>
        <NotificationList />
      </SignedInGate>
    </main>
  );
}
