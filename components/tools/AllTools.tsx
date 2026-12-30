"use client";

import { useQuery } from "convex/react";
import { useState } from "react";
import { ToolCard } from "@/components/tools/ToolCard";
import { fieldClass } from "@/components/ui/styles";
import { EmptyMessage, LoadingMessage } from "@/components/ui/StateMessage";
import { api } from "@/convex/_generated/api";
import { CATEGORY_LABELS, type ToolCategory } from "@/lib/categories";

const ALL = "all";

export function AllTools() {
  const [category, setCategory] = useState<ToolCategory | typeof ALL>(ALL);
  // The filter runs in Convex (an index on status + category), not in the browser.
  const tools = useQuery(api.tools.listActive, category === ALL ? {} : { category });

  return (
    <>
      <label className="mb-4 flex max-w-xs flex-col gap-1 text-sm font-medium">
        Category
        <select
          value={category}
          onChange={(event) => setCategory(event.target.value as ToolCategory | typeof ALL)}
          className={fieldClass}
        >
          <option value={ALL}>All categories</option>
          {(Object.keys(CATEGORY_LABELS) as ToolCategory[]).map((key) => (
            <option key={key} value={key}>
              {CATEGORY_LABELS[key]}
            </option>
          ))}
        </select>
      </label>
      {tools === undefined ? (
        <LoadingMessage>Loading tools…</LoadingMessage>
      ) : tools.length === 0 ? (
        <EmptyMessage>
          {category === ALL ? "No tools are listed yet." : "No tools in this category yet. Try another one."}
        </EmptyMessage>
      ) : (
        <>
          <p aria-live="polite" className="mb-3 text-sm text-stone-600">
            {tools.length} {tools.length === 1 ? "tool" : "tools"}
          </p>
          <ul className="grid gap-3 sm:grid-cols-2">
            {tools.map((tool) => (
              <ToolCard key={tool._id} tool={tool} />
            ))}
          </ul>
        </>
      )}
    </>
  );
}
