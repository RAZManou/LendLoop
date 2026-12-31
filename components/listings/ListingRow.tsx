"use client";

import { useMutation } from "convex/react";
import Link from "next/link";
import { useState } from "react";
import { ToolForm } from "@/components/listings/ToolForm";
import { AvailabilityBadge } from "@/components/ui/AvailabilityBadge";
import { CardArrow } from "@/components/ui/CardArrow";
import { CategoryCover } from "@/components/ui/CategoryIcon";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Icon } from "@/components/ui/Icon";
import { ResultMessage } from "@/components/ui/StateMessage";
import { badgeClass, cardClass, interactiveCardClass, secondaryButtonClass, stretchedLinkClass } from "@/components/ui/styles";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { CATEGORY_LABELS, CONDITION_LABELS, type ToolCategory, type ToolCondition } from "@/lib/categories";
import { useAction } from "@/lib/useAction";

type Listing = {
  _id: Id<"tools">;
  name: string;
  category: ToolCategory;
  condition: ToolCondition;
  description: string;
  status: "active" | "archived";
  availability: { state: "available" | "on_loan" | "overdue"; until?: string; nextBookingStart?: string };
};

export function ListingRow({ tool }: { tool: Listing }) {
  const update = useMutation(api.tools.update);
  const archive = useMutation(api.tools.archive);
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const { run, pending, error } = useAction();
  const archived = tool.status === "archived";

  // While the edit form is open, the card spans the whole row (the form
  // needs the width) and the title stops covering it, so the form stays usable.
  return (
    <li
      className={`${editing ? `${cardClass} sm:col-span-2 lg:col-span-3` : `${interactiveCardClass} group`} relative flex flex-col overflow-hidden`}
    >
      <CategoryCover category={tool.category} muted={archived}>
        {archived ? (
          <span className={`${badgeClass} bg-white text-stone-800 ring-stone-300`}>
            <Icon name="archive" className="size-3.5" />
            Archived
          </span>
        ) : (
          <AvailabilityBadge availability={tool.availability} />
        )}
      </CategoryCover>
      <div className="flex flex-1 flex-col p-5">
        <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">{CATEGORY_LABELS[tool.category]}</p>
        <h3 className="mt-1 text-lg font-bold tracking-tight text-stone-900 transition-colors duration-150 group-hover:text-brand-800">
          <Link href={`/tools/${tool._id}`} className={editing ? "rounded-sm hover:underline focus-visible:outline-2 focus-visible:outline-brand-700" : stretchedLinkClass}>
            {tool.name}
          </Link>
        </h3>
        <p className="mt-1 text-sm text-stone-600">Condition: {CONDITION_LABELS[tool.condition]}</p>
        {archived && <p className="mt-1 text-sm text-stone-600">Hidden from All tools. Past loans still show it.</p>}

        {editing ? (
          <div className="relative mt-4 border-t border-stone-100 pt-5">
            <ToolForm
              initial={{ name: tool.name, category: tool.category, condition: tool.condition, description: tool.description }}
              submitLabel="Save changes"
              onSubmit={async (values) => {
                await update({ toolId: tool._id, ...values });
                setEditing(false);
              }}
              onCancel={() => setEditing(false)}
            />
          </div>
        ) : (
          <div className="mt-auto flex items-end justify-between gap-3 pt-5">
            {!archived && (
              // `relative` lifts the buttons above the card's stretched link.
              <div className="relative flex flex-wrap gap-2">
                <button type="button" onClick={() => setEditing(true)} className={secondaryButtonClass}>
                  <Icon name="pencil" className="size-4" />
                  Edit
                </button>
                <button type="button" disabled={pending} onClick={() => setConfirming(true)} className={secondaryButtonClass}>
                  <Icon name="archive" className="size-4" />
                  {pending ? "Archiving…" : "Archive"}
                </button>
              </div>
            )}
            <CardArrow className="ml-auto" />
          </div>
        )}
        {error && (
          <div className="relative mt-3">
            <ResultMessage ok={false}>{error}</ResultMessage>
          </div>
        )}
      </div>
      <ConfirmDialog
        open={confirming}
        title="Archive this tool?"
        confirmLabel="Archive"
        danger
        onConfirm={() => {
          setConfirming(false);
          void run(() => archive({ toolId: tool._id }));
        }}
        onCancel={() => setConfirming(false)}
      >
        “{tool.name}” will disappear from All tools. Your loan history keeps it. You cannot archive a tool that has a pending or approved request.
      </ConfirmDialog>
    </li>
  );
}
