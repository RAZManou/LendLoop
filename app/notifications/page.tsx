import type { Metadata } from "next";
import { SignedInGate } from "@/components/SignedInGate";
import { PageHeader } from "@/components/ui/PageHeader";
import { NotificationList } from "@/components/notifications/NotificationList";

export const metadata: Metadata = { title: "Notifications · LendLoop" };

export default function NotificationsPage() {
  return (
    <main id="main" className="mx-auto max-w-4xl px-4 py-10">
      <PageHeader icon="bell" title="Notifications">
        Messages about your requests and loans, newest first.
      </PageHeader>
      <SignedInGate>
        <NotificationList />
      </SignedInGate>
    </main>
  );
}
