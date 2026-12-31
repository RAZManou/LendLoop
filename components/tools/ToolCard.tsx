import Link from "next/link";
import { OwnerLine } from "@/components/tools/OwnerLine";
import { AvailabilityBadge } from "@/components/ui/AvailabilityBadge";
import { CategoryCover } from "@/components/ui/CategoryIcon";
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
    <li className={`${interactiveCardClass} group relative flex flex-col overflow-hidden`}>
      <CategoryCover category={tool.category}>
        <AvailabilityBadge availability={tool.availability} />
      </CategoryCover>
      <div className="flex flex-1 flex-col p-5">
        <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">{CATEGORY_LABELS[tool.category]}</p>
        <h3 className="mb-4 mt-1 text-lg font-bold tracking-tight text-stone-900 transition-colors duration-150 group-hover:text-brand-800">
          {/* The link's ::after covers the whole card, so the card is one big
              click target and the link's name stays the tool name. */}
          <Link href={`/tools/${tool._id}`} className="after:absolute after:inset-0 after:rounded-card focus-visible:outline-none">
            {tool.name}
          </Link>
        </h3>
        <div className="mt-auto flex items-center justify-between gap-3 border-t border-stone-100 pt-4">
          <OwnerLine ownerName={tool.ownerName} isOwner={tool.isOwner} ownerIsTrustedLender={tool.ownerIsTrustedLender} />
          <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-stone-100 text-stone-500 transition duration-200 ease-soft group-hover:bg-brand-600 group-hover:text-white">
            <Icon name="arrowRight" className="size-4 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5" />
          </span>
        </div>
      </div>
    </li>
  );
}
