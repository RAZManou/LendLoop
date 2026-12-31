import type { Metadata } from "next";
import { SignedInGate } from "@/components/SignedInGate";
import { ToolDetail } from "@/components/tools/ToolDetail";
import type { Id } from "@/convex/_generated/dataModel";
import { containerClass } from "@/components/ui/styles";

export const metadata: Metadata = { title: "Tool · LendLoop" };

export default async function ToolPage({ params }: { params: Promise<{ toolId: string }> }) {
  const { toolId } = await params;
  return (
    <main id="main" className={`${containerClass} py-10 sm:py-14`}>
      <SignedInGate>
        {/* The URL segment is untrusted text. Convex's `v.id("tools")` rejects
            anything that is not a real tool ID, and `tools.get` re-checks access. */}
        <ToolDetail toolId={toolId as Id<"tools">} />
      </SignedInGate>
    </main>
  );
}
