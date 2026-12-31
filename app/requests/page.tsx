import type { Metadata } from "next";
import { SignedInGate } from "@/components/SignedInGate";
import { PageHeader } from "@/components/ui/PageHeader";
import { LoanList } from "@/components/loans/LoanList";

export const metadata: Metadata = { title: "My requests · LendLoop" };

export default function RequestsPage() {
  return (
    <main id="main" className="mx-auto max-w-4xl px-4 py-10">
      <PageHeader icon="calendar" title="My requests">
        The tools you asked to borrow, and the lender&apos;s answer to each request.
      </PageHeader>
      <SignedInGate>
        <LoanList as="borrower" />
      </SignedInGate>
    </main>
  );
}
