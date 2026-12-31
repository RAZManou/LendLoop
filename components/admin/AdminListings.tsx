"use client";

import { useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { OwnerLine } from "@/components/tools/OwnerLine";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Detail } from "@/components/ui/Detail";
import { Icon } from "@/components/ui/Icon";
import { EmptyMessage, LoadingMessage, ResultMessage } from "@/components/ui/StateMessage";
import { cardClass, secondaryButtonClass } from "@/components/ui/styles";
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
      <h2 id="admin-listings" className="text-xl font-semibold">
        Listings
      </h2>
      <p className="mb-4 mt-1 max-w-prose text-sm text-stone-600">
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
        <ul className="grid gap-3 sm:grid-cols-2">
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
    <li className={`${cardClass} p-4`}>
      <div className="flex gap-4">
        <CategoryIcon category={category} />
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold text-stone-900">
            <Link href={`/tools/${toolId}`} className="hover:underline focus-visible:outline-2 focus-visible:outline-brand-700">
              {name}
            </Link>
          </h3>
          <p className="mt-1 text-sm text-stone-600">{CATEGORY_LABELS[category]}</p>
          <div className="mt-2 grid gap-1.5 text-sm text-stone-600">
            <OwnerLine ownerName={ownerName} isOwner={isOwner} ownerIsTrustedLender={ownerIsTrustedLender} />
            <Detail icon="hourglass">
              {pendingCount} pending {pendingCount === 1 ? "request" : "requests"}
            </Detail>
          </div>
        </div>
      </div>
      <div className="mt-4">
        <button
          type="button"
          disabled={pending}
          aria-label={`Remove listing ${name}`}
          onClick={() => setConfirming(true)}
          className={`inline-flex items-center gap-1.5 ${secondaryButtonClass}`}
        >
          <Icon name="archive" className="size-4" />
          {pending ? "Removing…" : "Remove listing"}
        </button>
      </div>
      {error && (
        <div className="mt-2">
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
