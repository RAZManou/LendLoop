"use client";

import { useMutation, useQuery } from "convex/react";
import { ListingRow } from "@/components/listings/ListingRow";
import { ToolForm } from "@/components/listings/ToolForm";
import { EmptyMessage, LoadingMessage } from "@/components/ui/StateMessage";
import { cardClass } from "@/components/ui/styles";
import { api } from "@/convex/_generated/api";

export function MyListings() {
  const tools = useQuery(api.tools.listMine, {});
  const create = useMutation(api.tools.create);

  return (
    <div className="grid gap-10">
      <section aria-labelledby="list-a-tool" className={`${cardClass} p-5 sm:p-6`}>
        <h2 id="list-a-tool" className="text-xl font-semibold">
          List a tool
        </h2>
        <p className="mb-4 mt-1 text-sm text-stone-600">
          Neighbors see the name, category, condition and description. The tool stays yours: you answer every request.
        </p>
        <ToolForm submitLabel="List tool" resetOnSuccess onSubmit={(values) => create(values)} />
      </section>
      <section aria-labelledby="your-tools">
        <h2 id="your-tools" className="text-xl font-semibold">
          Your tools
        </h2>
        <p className="mb-4 mt-1 text-sm text-stone-600">
          Archive a tool to stop lending it. A tool with a pending or approved request cannot be archived.
        </p>
        {tools === undefined ? (
          <LoadingMessage>Loading your tools…</LoadingMessage>
        ) : tools.length === 0 ? (
          <EmptyMessage>You have not listed a tool yet. Fill in the form above to lend your first one.</EmptyMessage>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {tools.map((tool) => (
              <ListingRow key={tool._id} tool={tool} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
