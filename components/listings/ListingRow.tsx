"use client";

import { useMutation } from "convex/react";
import Link from "next/link";
import { useState } from "react";
import { ToolForm } from "@/components/listings/ToolForm";
import { AvailabilityBadge } from "@/components/ui/AvailabilityBadge";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { secondaryButtonClass } from "@/components/ui/styles";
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
    <li className="rounded-lg border border-stone-200 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="font-medium">
          <Link href={`/tools/${tool._id}`} className="hover:underline">
            {tool.name}
          </Link>
        </h3>
        {archived ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2.5 py-0.5 text-sm font-medium text-stone-800 ring-1 ring-inset ring-stone-300">
            <span aria-hidden="true">🗄</span>
            Archived
          </span>
        ) : (
          <AvailabilityBadge availability={tool.availability} />
        )}
      </div>
      <p className="mt-1 text-sm text-stone-600">
        {CATEGORY_LABELS[tool.category]} · Condition: {CONDITION_LABELS[tool.condition]}
      </p>

      {editing ? (
        <div className="mt-4">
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
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => setEditing(true)} className={secondaryButtonClass}>
              Edit
            </button>
            <button type="button" disabled={pending} onClick={() => setConfirming(true)} className={secondaryButtonClass}>
              {pending ? "Archiving…" : "Archive"}
            </button>
          </div>
        )
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          ✕ {error}
        </p>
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
