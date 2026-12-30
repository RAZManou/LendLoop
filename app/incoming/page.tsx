import type { Metadata } from "next";
import { SignedInGate } from "@/components/SignedInGate";
import { LoanList } from "@/components/loans/LoanList";

export const metadata: Metadata = { title: "Incoming requests · LendLoop" };

export default function IncomingPage() {
  return (
    <main id="main" className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="text-3xl font-bold">Incoming requests</h1>
      <p className="mt-2 mb-6 max-w-prose text-stone-600">Neighbors asking to borrow your tools. Approve or decline, and confirm when a tool is back.</p>
      <SignedInGate>
        <LoanList as="lender" />
      </SignedInGate>
    </main>
  );
}
