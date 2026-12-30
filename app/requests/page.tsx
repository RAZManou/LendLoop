import type { Metadata } from "next";
import { SignedInGate } from "@/components/SignedInGate";
import { LoanList } from "@/components/loans/LoanList";

export const metadata: Metadata = { title: "My requests · LendLoop" };

export default function RequestsPage() {
  return (
    <main id="main" className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="text-3xl font-bold">My requests</h1>
      <p className="mt-2 mb-6 max-w-prose text-stone-600">The tools you asked to borrow, and the answers so far.</p>
      <SignedInGate>
        <LoanList as="borrower" />
      </SignedInGate>
    </main>
  );
}
