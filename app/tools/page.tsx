import type { Metadata } from "next";
import { SignedInGate } from "@/components/SignedInGate";
import { PageHeader } from "@/components/ui/PageHeader";
import { AllTools } from "@/components/tools/AllTools";

export const metadata: Metadata = { title: "All tools · LendLoop" };

export default function ToolsPage() {
  return (
    <main id="main" className="mx-auto max-w-4xl px-4 py-10">
      <PageHeader icon="hammer" title="All tools">
        Everything your neighbors are lending, and whether it is free today. Open a tool to see its booked dates and ask for it.
      </PageHeader>
      <SignedInGate>
        <AllTools />
      </SignedInGate>
    </main>
  );
}
