import Link from "next/link";
import { AvailabilityBadge } from "@/components/ui/AvailabilityBadge";
import type { Doc } from "@/convex/_generated/dataModel";
import { CATEGORY_LABELS } from "@/lib/categories";

type ToolCardData = {
  _id: Doc<"tools">["_id"];
  name: string;
  category: keyof typeof CATEGORY_LABELS;
  ownerName: string;
  ownerIsTrustedLender: boolean;
  isOwner: boolean;
  availability: { state: "available" | "on_loan" | "overdue"; until?: string; nextBookingStart?: string };
};

export function ToolCard({ tool }: { tool: ToolCardData }) {
  return (
    <li className="rounded-lg border border-stone-200 bg-white p-4 focus-within:outline-2 focus-within:outline-stone-900">
      <h3 className="font-medium">
        <Link href={`/tools/${tool._id}`} className="hover:underline focus-visible:outline-none">
          {tool.name}
        </Link>
      </h3>
      <p className="text-sm text-stone-600">{CATEGORY_LABELS[tool.category]}</p>
      <p className="mt-1 text-sm text-stone-600">
        {tool.isOwner ? "Your tool" : `From ${tool.ownerName}`}
        {tool.ownerIsTrustedLender && " · Trusted lender"}
      </p>
      <div className="mt-3">
        <AvailabilityBadge availability={tool.availability} />
      </div>
    </li>
  );
}
