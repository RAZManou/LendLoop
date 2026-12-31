import Link from "next/link";
import { OwnerLine } from "@/components/tools/OwnerLine";
import { AvailabilityBadge } from "@/components/ui/AvailabilityBadge";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { Icon } from "@/components/ui/Icon";
import { interactiveCardClass } from "@/components/ui/styles";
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
    <li className={`${interactiveCardClass} group relative flex gap-4 p-4`}>
      <CategoryIcon category={tool.category} />
      <div className="min-w-0 flex-1">
        <h3 className="font-semibold text-stone-900 transition-colors duration-150 group-hover:text-brand-800">
          {/* The link's ::after covers the whole card, so the card is one big
              click target and the link's name stays the tool name. */}
          <Link href={`/tools/${tool._id}`} className="after:absolute after:inset-0 after:rounded-card focus-visible:outline-none">
            {tool.name}
          </Link>
        </h3>
        <p className="text-sm text-stone-600">{CATEGORY_LABELS[tool.category]}</p>
        <div className="mt-2">
          <OwnerLine ownerName={tool.ownerName} isOwner={tool.isOwner} ownerIsTrustedLender={tool.ownerIsTrustedLender} />
        </div>
        <div className="mt-3">
          <AvailabilityBadge availability={tool.availability} />
        </div>
      </div>
      <Icon
        name="arrowRight"
        className="size-4 self-center text-stone-400 transition duration-150 group-hover:text-brand-700 motion-safe:group-hover:translate-x-0.5"
      />
    </li>
  );
}
