import type { Metadata } from "next";
import { SignedInGate } from "@/components/SignedInGate";
import { PageHeader } from "@/components/ui/PageHeader";
import { LoanList } from "@/components/loans/LoanList";
import { containerClass } from "@/components/ui/styles";

export const metadata: Metadata = { title: "My requests · LendLoop" };

export default function RequestsPage() {
  return (
    <main id="main" className={`${containerClass} py-10 sm:py-14`}>
      <PageHeader icon="calendar" title="My requests">
        The tools you asked to borrow, and the lender&apos;s answer to each request.
      </PageHeader>
      <SignedInGate>
        <LoanList as="borrower" />
      </SignedInGate>
    </main>
  );
}
