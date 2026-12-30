import type { Metadata } from "next";
import { SignedInGate } from "@/components/SignedInGate";
import { MyListings } from "@/components/listings/MyListings";

export const metadata: Metadata = { title: "My listings · LendLoop" };

export default function ListingsPage() {
  return (
    <main id="main" className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="text-3xl font-bold">My listings</h1>
      <p className="mt-2 mb-6 max-w-prose text-stone-600">The tools you lend. List a new one, edit it, or archive it.</p>
      <SignedInGate>
        <MyListings />
      </SignedInGate>
    </main>
  );
}
