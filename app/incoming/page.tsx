import type { Metadata } from "next";
import { SignedInGate } from "@/components/SignedInGate";
import { PageHeader } from "@/components/ui/PageHeader";
import { LoanList } from "@/components/loans/LoanList";

export const metadata: Metadata = { title: "Incoming requests · LendLoop" };

export default function IncomingPage() {
  return (
    <main id="main" className="mx-auto max-w-4xl px-4 py-10">
      <PageHeader icon="inbox" title="Incoming requests">
        Neighbors asking to borrow your tools. Approve or decline each request, and confirm when a tool is back.
      </PageHeader>
      <SignedInGate>
        <LoanList as="lender" />
      </SignedInGate>
    </main>
  );
}
