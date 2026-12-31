"use client";

import { useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { OwnerLine } from "@/components/tools/OwnerLine";
import { CardArrow } from "@/components/ui/CardArrow";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Detail } from "@/components/ui/Detail";
import { Icon } from "@/components/ui/Icon";
import { EmptyMessage, LoadingMessage, ResultMessage } from "@/components/ui/StateMessage";
import { interactiveCardClass, secondaryButtonClass, sectionHelpClass, sectionTitleClass, stretchedLinkClass } from "@/components/ui/styles";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { countPendingByTool } from "@/lib/adminLoans";
import { CATEGORY_LABELS, type ToolCategory } from "@/lib/categories";
import { useAction } from "@/lib/useAction";

export function AdminListings() {
  const tools = useQuery(api.tools.listActive, {});
  const pendingLoans = useQuery(api.admin.listLoans, { status: "pending" });
  const pendingByTool = useMemo(() => countPendingByTool(pendingLoans ?? []), [pendingLoans]);
  // Kept here, not in the row: a removed tool leaves the list, and its row with it.
  const [notice, setNotice] = useState<string | null>(null);

  return (
    <section aria-labelledby="admin-listings">
      <h2 id="admin-listings" className={sectionTitleClass}>
        Listings
      </h2>
      <p className={sectionHelpClass}>
        Every tool neighbors can borrow right now. Remove one that breaks the rules: its pending requests are declined, and
        approved loans run to their end.
      </p>
      {/* The live region stays mounted so screen readers announce the text when it changes. */}
      <p role="status" className="mb-3 flex items-start gap-1.5 text-sm text-accent-700">
        {notice && (
          <>
            <Icon name="check" className="mt-0.5 size-4" />
            <span>{notice}</span>
          </>
        )}
      </p>
      {tools === undefined ? (
        <LoadingMessage>Loading listings…</LoadingMessage>
      ) : tools.length === 0 ? (
        <EmptyMessage>No active listings, so there is nothing to moderate. Tools appear here as soon as a neighbor lists one.</EmptyMessage>
      ) : (
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {tools.map((tool) => (
            <ListingItem
              key={tool._id}
              toolId={tool._id}
              name={tool.name}
              category={tool.category}
              ownerName={tool.ownerName}
              isOwner={tool.isOwner}
              ownerIsTrustedLender={tool.ownerIsTrustedLender}
              pendingCount={pendingByTool.get(tool._id) ?? 0}
              onRemoved={(declined) =>
                setNotice(`“${tool.name}” removed. ${declined} pending ${declined === 1 ? "request was" : "requests were"} declined.`)
              }
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function ListingItem({
  toolId,
  name,
  category,
  ownerName,
  isOwner,
  ownerIsTrustedLender,
  pendingCount,
  onRemoved,
}: {
  toolId: Id<"tools">;
  name: string;
  category: ToolCategory;
  ownerName: string;
  isOwner: boolean;
  ownerIsTrustedLender: boolean;
  pendingCount: number;
  onRemoved: (declined: number) => void;
}) {
  const removeListing = useMutation(api.admin.removeListing);
  const [confirming, setConfirming] = useState(false);
  const { run, pending, error } = useAction();

  return (
    <li className={`${interactiveCardClass} group relative flex flex-col p-5`}>
      <div className="flex gap-4">
        <CategoryIcon category={category} size="md" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">{CATEGORY_LABELS[category]}</p>
          <h3 className="mt-0.5 text-lg font-bold tracking-tight text-stone-900 transition-colors duration-150 group-hover:text-brand-800">
            <Link href={`/tools/${toolId}`} className={stretchedLinkClass}>
              {name}
            </Link>
          </h3>
          <div className="mt-2 grid gap-1.5 text-sm text-stone-600">
            <OwnerLine ownerName={ownerName} isOwner={isOwner} ownerIsTrustedLender={ownerIsTrustedLender} />
            <Detail icon="hourglass">
              {pendingCount} pending {pendingCount === 1 ? "request" : "requests"}
            </Detail>
          </div>
        </div>
      </div>
      <div className="mt-auto flex items-end justify-between gap-3 pt-5">
        {/* `relative` lifts the button above the card's stretched link. */}
        <button
          type="button"
          disabled={pending}
          aria-label={`Remove listing ${name}`}
          onClick={() => setConfirming(true)}
          className={`relative ${secondaryButtonClass}`}
        >
          <Icon name="archive" className="size-4" />
          {pending ? "Removing…" : "Remove listing"}
        </button>
        <CardArrow className="ml-auto" />
      </div>
      {error && (
        <div className="relative mt-3">
          <ResultMessage ok={false}>{error}</ResultMessage>
        </div>
      )}
      <ConfirmDialog
        open={confirming}
        title="Remove this listing?"
        confirmLabel="Remove"
        danger
        onConfirm={() => {
          setConfirming(false);
          void run(async () => {
            const { declined } = await removeListing({ toolId });
            onRemoved(declined);
          });
        }}
        onCancel={() => setConfirming(false)}
      >
        “{name}” will be archived. {pendingCount} pending {pendingCount === 1 ? "request" : "requests"} will be declined and the
        borrowers told. Approved loans are kept, so the lender can still confirm the return. This cannot be undone.
      </ConfirmDialog>
    </li>
  );
}
