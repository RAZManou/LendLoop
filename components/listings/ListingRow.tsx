"use client";

import { useMutation } from "convex/react";
import Link from "next/link";
import { useState } from "react";
import { ToolForm } from "@/components/listings/ToolForm";
import { AvailabilityBadge } from "@/components/ui/AvailabilityBadge";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Icon } from "@/components/ui/Icon";
import { ResultMessage } from "@/components/ui/StateMessage";
import { badgeClass, cardClass, secondaryButtonClass } from "@/components/ui/styles";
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

  return (
    <li className={`${cardClass} p-4 ${archived ? "border-dashed" : ""}`}>
      <div className="flex gap-4">
        <CategoryIcon category={tool.category} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h3 className="font-semibold text-stone-900">
              <Link href={`/tools/${tool._id}`} className="hover:underline focus-visible:outline-2 focus-visible:outline-brand-700">
                {tool.name}
              </Link>
            </h3>
            {archived ? (
              <span className={`${badgeClass} bg-stone-100 text-stone-800 ring-stone-300`}>
                <Icon name="archive" className="size-3.5" />
                Archived
              </span>
            ) : (
              <AvailabilityBadge availability={tool.availability} />
            )}
          </div>
          <p className="mt-1 text-sm text-stone-600">
            {CATEGORY_LABELS[tool.category]} · Condition: {CONDITION_LABELS[tool.condition]}
          </p>
          {archived && <p className="mt-1 text-sm text-stone-600">Hidden from All tools. Past loans still show it.</p>}
        </div>
      </div>

      {editing ? (
        <div className="mt-4 border-t border-stone-200 pt-4">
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
        !archived && (
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={() => setEditing(true)} className={`inline-flex items-center gap-1.5 ${secondaryButtonClass}`}>
              <Icon name="pencil" className="size-4" />
              Edit
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => setConfirming(true)}
              className={`inline-flex items-center gap-1.5 ${secondaryButtonClass}`}
            >
              <Icon name="archive" className="size-4" />
              {pending ? "Archiving…" : "Archive"}
            </button>
          </div>
        )
      )}
      {error && (
        <div className="mt-2">
          <ResultMessage ok={false}>{error}</ResultMessage>
        </div>
      )}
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
