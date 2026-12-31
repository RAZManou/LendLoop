import type { Metadata } from "next";
import { SignedInGate } from "@/components/SignedInGate";
import { PageHeader } from "@/components/ui/PageHeader";
import { NotificationList } from "@/components/notifications/NotificationList";
import { containerClass } from "@/components/ui/styles";

export const metadata: Metadata = { title: "Notifications · LendLoop" };

export default function NotificationsPage() {
  return (
    <main id="main" className={`${containerClass} py-10 sm:py-14`}>
      <PageHeader icon="bell" title="Notifications">
        Messages about your requests and loans, newest first.
      </PageHeader>
      <SignedInGate>
        <NotificationList />
      </SignedInGate>
    </main>
  );
}
