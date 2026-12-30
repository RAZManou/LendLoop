"use client";

import { useMutation, useQuery } from "convex/react";
import { ListingRow } from "@/components/listings/ListingRow";
import { ToolForm } from "@/components/listings/ToolForm";
import { EmptyMessage, LoadingMessage } from "@/components/ui/StateMessage";
import { api } from "@/convex/_generated/api";

export function MyListings() {
  const tools = useQuery(api.tools.listMine, {});
  const create = useMutation(api.tools.create);

  return (
    <div className="grid gap-10">
      <section aria-labelledby="list-a-tool">
        <h2 id="list-a-tool" className="mb-3 text-xl font-semibold">
          List a tool
        </h2>
        <ToolForm submitLabel="List tool" resetOnSuccess onSubmit={(values) => create(values)} />
      </section>
      <section aria-labelledby="your-tools">
        <h2 id="your-tools" className="mb-3 text-xl font-semibold">
          Your tools
        </h2>
        {tools === undefined ? (
          <LoadingMessage>Loading your tools…</LoadingMessage>
        ) : tools.length === 0 ? (
          <EmptyMessage>You have not listed a tool yet. Use the form above.</EmptyMessage>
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
