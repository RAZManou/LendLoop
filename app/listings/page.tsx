import type { Metadata } from "next";
import { SignedInGate } from "@/components/SignedInGate";
import { PageHeader } from "@/components/ui/PageHeader";
import { MyListings } from "@/components/listings/MyListings";

export const metadata: Metadata = { title: "My listings · LendLoop" };

export default function ListingsPage() {
  return (
    <main id="main" className="mx-auto max-w-4xl px-4 py-10">
      <PageHeader icon="plusBox" title="My listings">
        The tools you lend. List a new one, edit its details, or archive it when you stop lending it.
      </PageHeader>
      <SignedInGate>
        <MyListings />
      </SignedInGate>
    </main>
  );
}
