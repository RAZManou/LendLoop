"use client";

import { useQuery } from "convex/react";
import { AvailabilityBadge } from "@/components/ui/AvailabilityBadge";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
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
    <ul className="grid gap-3 sm:grid-cols-2">
      {tools.map((tool, index) => (
        // The public projection has no ID on purpose, so the index is the key.
        <li key={index} className={`${cardClass} flex items-start gap-3 p-4`}>
          <CategoryIcon category={tool.category} />
          <div className="min-w-0 flex-1">
            <p className="font-medium text-stone-900">{tool.name}</p>
            <p className="text-sm text-stone-600">{CATEGORY_LABELS[tool.category]}</p>
          </div>
          {/* The query returns only tools that are free today. */}
          <AvailabilityBadge availability={{ state: "available" }} />
        </li>
      ))}
    </ul>
  );
}
