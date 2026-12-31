import type { Metadata } from "next";
import { SignedInGate } from "@/components/SignedInGate";
import { PageHeader } from "@/components/ui/PageHeader";
import { MyListings } from "@/components/listings/MyListings";
import { containerClass } from "@/components/ui/styles";

export const metadata: Metadata = { title: "My listings · LendLoop" };

export default function ListingsPage() {
  return (
    <main id="main" className={`${containerClass} py-10 sm:py-14`}>
      <PageHeader icon="plusBox" title="My listings">
        The tools you lend. List a new one, edit its details, or archive it when you stop lending it.
      </PageHeader>
      <SignedInGate>
        <MyListings />
      </SignedInGate>
    </main>
  );
}
