import type { Metadata } from "next";
import { SignedInGate } from "@/components/SignedInGate";
import { PageHeader } from "@/components/ui/PageHeader";
import { LoanList } from "@/components/loans/LoanList";
import { containerClass } from "@/components/ui/styles";

export const metadata: Metadata = { title: "Incoming requests · LendLoop" };

export default function IncomingPage() {
  return (
    <main id="main" className={`${containerClass} py-10 sm:py-14`}>
      <PageHeader icon="inbox" title="Incoming requests">
        Neighbors asking to borrow your tools. Approve or decline each request, and confirm when a tool is back.
      </PageHeader>
      <SignedInGate>
        <LoanList as="lender" />
      </SignedInGate>
    </main>
  );
}
