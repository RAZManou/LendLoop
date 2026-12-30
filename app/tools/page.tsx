import type { Metadata } from "next";
import { SignedInGate } from "@/components/SignedInGate";
import { AllTools } from "@/components/tools/AllTools";

export const metadata: Metadata = { title: "All tools · LendLoop" };

export default function ToolsPage() {
  return (
    <main id="main" className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="text-3xl font-bold">All tools</h1>
      <p className="mt-2 mb-6 max-w-prose text-stone-600">Everything your neighbors are lending, and whether it is free today.</p>
      <SignedInGate>
        <AllTools />
      </SignedInGate>
    </main>
  );
}
