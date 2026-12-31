"use client";

import { useQuery } from "convex/react";
import Link from "next/link";
import { useState } from "react";
import { ToolCard } from "@/components/tools/ToolCard";
import { EmptyMessage, LoadingMessage } from "@/components/ui/StateMessage";
import { CATEGORY_ICONS } from "@/components/ui/CategoryIcon";
import { Icon, type IconName } from "@/components/ui/Icon";
import { chipClass, hintClass, linkClass, secondaryButtonClass } from "@/components/ui/styles";
import { api } from "@/convex/_generated/api";
import { CATEGORY_LABELS, type ToolCategory } from "@/lib/categories";

const ALL = "all";
type Filter = ToolCategory | typeof ALL;

const FILTERS: { value: Filter; label: string; icon: IconName }[] = [
  { value: ALL, label: "All categories", icon: "grid" },
  ...(Object.keys(CATEGORY_LABELS) as ToolCategory[]).map((key) => ({
    value: key,
    label: CATEGORY_LABELS[key],
    icon: CATEGORY_ICONS[key],
  })),
];

export function AllTools() {
  const [category, setCategory] = useState<Filter>(ALL);
  // The filter runs in Convex (an index on status + category), not in the browser.
  const tools = useQuery(api.tools.listActive, category === ALL ? {} : { category });

  return (
    <>
      {/* Real radio buttons drawn as chips: the arrow keys move between them
          and screen readers announce "1 of 8", with no script of our own. */}
      <fieldset className="mb-8">
        <legend className="mb-3 text-sm font-semibold text-stone-800">Category</legend>
        <div className="flex flex-wrap gap-2">
          {FILTERS.map((filter) => (
            <label key={filter.value} className={chipClass}>
              <input
                type="radio"
                name="category"
                value={filter.value}
                checked={category === filter.value}
                onChange={() => setCategory(filter.value)}
                className="sr-only"
              />
              <Icon name={filter.icon} className="size-4" />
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
          <p aria-live="polite" className="mb-4 text-sm font-medium text-stone-600">
            {tools.length} {tools.length === 1 ? "tool" : "tools"}
          </p>
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {tools.map((tool) => (
              <ToolCard key={tool._id} tool={tool} />
            ))}
          </ul>
        </>
      )}
    </>
  );
}
