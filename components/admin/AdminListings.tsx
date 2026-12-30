"use client";

import { useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyMessage, LoadingMessage } from "@/components/ui/StateMessage";
import { secondaryButtonClass } from "@/components/ui/styles";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { countPendingByTool } from "@/lib/adminLoans";
import { CATEGORY_LABELS } from "@/lib/categories";
import { useAction } from "@/lib/useAction";

export function AdminListings() {
  const tools = useQuery(api.tools.listActive, {});
  const pendingLoans = useQuery(api.admin.listLoans, { status: "pending" });
  const pendingByTool = useMemo(() => countPendingByTool(pendingLoans ?? []), [pendingLoans]);
  // Kept here, not in the row: a removed tool leaves the list, and its row with it.
  const [notice, setNotice] = useState<string | null>(null);

  return (
    <section aria-labelledby="admin-listings">
      <h2 id="admin-listings" className="mb-3 text-xl font-semibold">
        Listings
      </h2>
      {/* The live region stays mounted so screen readers announce the text when it changes. */}
      <p role="status" className="mb-3 text-sm text-green-800">
        {notice && `✓ ${notice}`}
      </p>
      {tools === undefined ? (
        <LoadingMessage>Loading listings…</LoadingMessage>
      ) : tools.length === 0 ? (
        <EmptyMessage>No active listings.</EmptyMessage>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {tools.map((tool) => (
            <ListingItem
              key={tool._id}
              toolId={tool._id}
              name={tool.name}
              category={tool.category}
              ownerName={tool.ownerName}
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
  pendingCount,
  onRemoved,
}: {
  toolId: Id<"tools">;
  name: string;
  category: keyof typeof CATEGORY_LABELS;
  ownerName: string;
  pendingCount: number;
  onRemoved: (declined: number) => void;
}) {
  const removeListing = useMutation(api.admin.removeListing);
  const [confirming, setConfirming] = useState(false);
  const { run, pending, error } = useAction();

  return (
    <li className="rounded-lg border border-stone-200 bg-white p-4">
      <h3 className="font-medium">
        <Link href={`/tools/${toolId}`} className="hover:underline">
          {name}
        </Link>
      </h3>
      <p className="text-sm text-stone-600">
        {CATEGORY_LABELS[category]} · From {ownerName}
      </p>
      <p className="text-sm text-stone-600">
        {pendingCount} pending {pendingCount === 1 ? "request" : "requests"}
      </p>
      <div className="mt-3">
        <button
          type="button"
          disabled={pending}
          aria-label={`Remove listing ${name}`}
          onClick={() => setConfirming(true)}
          className={secondaryButtonClass}
        >
          {pending ? "Removing…" : "Remove listing"}
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          ✕ {error}
        </p>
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
