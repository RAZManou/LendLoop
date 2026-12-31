"use client";

import { useQuery } from "convex/react";
import { AvailabilityBadge } from "@/components/ui/AvailabilityBadge";
import { CategoryCover } from "@/components/ui/CategoryIcon";
import { EmptyMessage, LoadingMessage } from "@/components/ui/StateMessage";
import { cardClass } from "@/components/ui/styles";
import { api } from "@/convex/_generated/api";
import { CATEGORY_LABELS } from "@/lib/categories";

export function PublicToolList() {
  const tools = useQuery(api.tools.listPublicAvailable);

  if (tools === undefined) {
    return <LoadingMessage>Loading tools…</LoadingMessage>;
  }
  if (tools.length === 0) {
    return <EmptyMessage>No tools are listed yet. Check back soon.</EmptyMessage>;
  }
  return (
    <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {tools.map((tool, index) => (
        // The public projection has no ID on purpose, so the index is the key.
        // Not a link: a visitor must sign in to open a tool, so the card does not lift.
        <li key={index} className={`${cardClass} overflow-hidden`}>
          {/* The query returns only tools that are free today. */}
          <CategoryCover category={tool.category}>
            <AvailabilityBadge availability={{ state: "available" }} />
          </CategoryCover>
          <div className="p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">{CATEGORY_LABELS[tool.category]}</p>
            <p className="mt-1 text-lg font-bold tracking-tight text-stone-900">{tool.name}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
