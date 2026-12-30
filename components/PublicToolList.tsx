"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { CATEGORY_LABELS } from "@/lib/categories";

export function PublicToolList() {
  const tools = useQuery(api.tools.listPublicAvailable);

  if (tools === undefined) {
    return <p className="text-stone-500">Loading tools…</p>;
  }
  if (tools.length === 0) {
    return <p className="text-stone-500">No tools are listed yet. Check back soon.</p>;
  }
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {tools.map((tool, index) => (
        // The public projection has no ID on purpose, so the index is the key.
        <li key={index} className="rounded-lg border border-stone-200 bg-white p-4">
          <p className="font-medium text-stone-900">{tool.name}</p>
          <p className="text-sm text-stone-600">{CATEGORY_LABELS[tool.category]}</p>
        </li>
      ))}
    </ul>
  );
}
