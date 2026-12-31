"use client";

import { useMutation, useQuery } from "convex/react";
import { ListingRow } from "@/components/listings/ListingRow";
import { ToolForm } from "@/components/listings/ToolForm";
import { CountBadge } from "@/components/ui/CountBadge";
import { Icon } from "@/components/ui/Icon";
import { EmptyMessage, LoadingMessage } from "@/components/ui/StateMessage";
import { cardClass, sectionHelpClass, sectionTitleClass } from "@/components/ui/styles";
import { api } from "@/convex/_generated/api";

export function MyListings() {
  const tools = useQuery(api.tools.listMine, {});
  const create = useMutation(api.tools.create);

  return (
    <div className="grid gap-12">
      <section aria-labelledby="list-a-tool" className={`${cardClass} p-6 sm:p-8`}>
        <div className="flex items-start gap-4">
          <span className="hidden size-11 shrink-0 items-center justify-center rounded-xl bg-linear-to-br from-brand-600 to-brand-800 text-white shadow-button sm:inline-flex">
            <Icon name="plusBox" className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="list-a-tool" className={sectionTitleClass}>
              List a tool
            </h2>
            <p className={sectionHelpClass}>
              Neighbors see the name, category, condition and description. The tool stays yours: you answer every request.
            </p>
            <ToolForm submitLabel="List tool" resetOnSuccess onSubmit={(values) => create(values)} />
          </div>
        </div>
      </section>
      <section aria-labelledby="your-tools">
        <h2 id="your-tools" className={`flex items-center gap-2.5 ${sectionTitleClass}`}>
          Your tools {tools !== undefined && tools.length > 0 && <CountBadge count={tools.length} />}
        </h2>
        <p className={sectionHelpClass}>
          Open a card to see the tool as neighbors do. Archive a tool to stop lending it. A tool with a pending or approved
          request cannot be archived.
        </p>
        {tools === undefined ? (
          <LoadingMessage>Loading your tools…</LoadingMessage>
        ) : tools.length === 0 ? (
          <EmptyMessage>You have not listed a tool yet. Fill in the form above to lend your first one.</EmptyMessage>
        ) : (
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {tools.map((tool) => (
              <ListingRow key={tool._id} tool={tool} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
