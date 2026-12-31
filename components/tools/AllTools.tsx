"use client";

import { useQuery } from "convex/react";
import Link from "next/link";
import { useState } from "react";
import { ToolCard } from "@/components/tools/ToolCard";
import { EmptyMessage, LoadingMessage } from "@/components/ui/StateMessage";
import { hintClass, linkClass, secondaryButtonClass } from "@/components/ui/styles";
import { api } from "@/convex/_generated/api";
import { CATEGORY_LABELS, type ToolCategory } from "@/lib/categories";

const ALL = "all";
type Filter = ToolCategory | typeof ALL;

const FILTERS: { value: Filter; label: string }[] = [
  { value: ALL, label: "All categories" },
  ...(Object.keys(CATEGORY_LABELS) as ToolCategory[]).map((key) => ({ value: key, label: CATEGORY_LABELS[key] })),
];

export function AllTools() {
  const [category, setCategory] = useState<Filter>(ALL);
  // The filter runs in Convex (an index on status + category), not in the browser.
  const tools = useQuery(api.tools.listActive, category === ALL ? {} : { category });

  return (
    <>
      {/* Real radio buttons drawn as chips: the arrow keys move between them
          and screen readers announce "1 of 8", with no script of our own. */}
      <fieldset className="mb-6">
        <legend className="mb-2 text-sm font-medium text-stone-800">Category</legend>
        <div className="flex flex-wrap gap-2">
          {FILTERS.map((filter) => (
            <label
              key={filter.value}
              className="cursor-pointer rounded-full border border-stone-300 bg-white px-3 py-1 text-sm text-stone-700 transition-colors duration-150 hover:border-stone-400 hover:bg-stone-100 has-checked:border-brand-700 has-checked:bg-brand-700 has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand-700"
            >
              <input
                type="radio"
                name="category"
                value={filter.value}
                checked={category === filter.value}
                onChange={() => setCategory(filter.value)}
                className="sr-only"
              />
              {filter.label}
            </label>
          ))}
        </div>
        <p className={`mt-3 ${hintClass}`}>
          Open a tool to see when it is booked and to ask for it. A &ldquo;Trusted lender&rdquo; badge means an admin
          has marked that neighbor as trusted.
        </p>
      </fieldset>
      {tools === undefined ? (
        <LoadingMessage>Loading tools…</LoadingMessage>
      ) : tools.length === 0 ? (
        category === ALL ? (
          <EmptyMessage
            action={
              <Link href="/listings" className={linkClass}>
                List the first tool
              </Link>
            }
          >
            No tools are listed yet. Have a drill or a ladder you rarely use? Lend it to your neighbors.
          </EmptyMessage>
        ) : (
          <EmptyMessage
            action={
              <button type="button" onClick={() => setCategory(ALL)} className={secondaryButtonClass}>
                Show all categories
              </button>
            }
          >
            No tools in this category yet. Try another one.
          </EmptyMessage>
        )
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
