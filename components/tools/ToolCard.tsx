import Link from "next/link";
import { OwnerLine } from "@/components/tools/OwnerLine";
import { AvailabilityBadge } from "@/components/ui/AvailabilityBadge";
import { CardArrow } from "@/components/ui/CardArrow";
import { CategoryCover } from "@/components/ui/CategoryIcon";
import { interactiveCardClass, stretchedLinkClass } from "@/components/ui/styles";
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
    <li className={`${interactiveCardClass} group relative flex flex-col overflow-hidden`}>
      <CategoryCover category={tool.category}>
        <AvailabilityBadge availability={tool.availability} />
      </CategoryCover>
      <div className="flex flex-1 flex-col p-5">
        <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">{CATEGORY_LABELS[tool.category]}</p>
        <h3 className="mb-4 mt-1 text-lg font-bold tracking-tight text-stone-900 transition-colors duration-150 group-hover:text-brand-800">
          <Link href={`/tools/${tool._id}`} className={stretchedLinkClass}>
            {tool.name}
          </Link>
        </h3>
        <div className="mt-auto flex items-center justify-between gap-3 border-t border-stone-100 pt-4">
          <OwnerLine ownerName={tool.ownerName} isOwner={tool.isOwner} ownerIsTrustedLender={tool.ownerIsTrustedLender} />
          <CardArrow />
        </div>
      </div>
    </li>
  );
}
