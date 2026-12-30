"use client";

import { useQuery } from "convex/react";
import Link from "next/link";
import { useState } from "react";
import { BookedRanges, RequestForm } from "@/components/tools/RequestForm";
import { AvailabilityBadge } from "@/components/ui/AvailabilityBadge";
import { LoadingMessage } from "@/components/ui/StateMessage";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { addDays, LOAN_MAX_ADVANCE_DAYS } from "@/convex/lib/loanRules";
import { CATEGORY_LABELS } from "@/lib/categories";
import { browserToday, formatDate } from "@/lib/loanForm";

const CONDITION_LABELS = {
  new: "New",
  like_new: "Like new",
  good: "Good",
  fair: "Fair",
  worn: "Worn",
} as const;

// A missing or archived tool makes `tools.get` throw NOT_FOUND. The
// `error.tsx` next to the page catches it and shows the message.
export function ToolDetail({ toolId }: { toolId: Id<"tools"> }) {
  const tool = useQuery(api.tools.get, { toolId });
  const [today] = useState(browserToday);
  // The booking window the server allows, so every blocked range that can
  // matter to a request is listed.
  const availability = useQuery(api.tools.checkAvailability, {
    toolId,
    startDate: today,
    endDate: addDays(today, LOAN_MAX_ADVANCE_DAYS),
  });

  if (tool === undefined) {
    return <LoadingMessage>Loading tool…</LoadingMessage>;
  }
  const blockedRanges = availability?.blockedRanges ?? [];

  return (
    <article>
      <Link href="/tools" className="text-sm text-stone-600 underline">
        ← All tools
      </Link>
      <h1 className="mt-3 text-3xl font-bold">{tool.name}</h1>
      <p className="mt-1 text-stone-600">
        {CATEGORY_LABELS[tool.category]} · Condition: {CONDITION_LABELS[tool.condition]}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <AvailabilityBadge availability={tool.availability} />
        {tool.availability.state === "available" && tool.availability.nextBookingStart && (
          <span className="text-sm text-stone-600">Next booking starts {formatDate(tool.availability.nextBookingStart)}</span>
        )}
      </div>
      <p className="mt-4 text-sm text-stone-600">
        {tool.isOwner ? "This is your tool." : `Lent by ${tool.ownerName}`}
        {tool.ownerIsTrustedLender && " · Trusted lender"}
      </p>
      {/* The description is plain text. React escapes it, so it cannot inject markup. */}
      <p className="mt-4 max-w-prose whitespace-pre-line text-stone-800">
        {tool.description === "" ? "No description." : tool.description}
      </p>

      <section aria-labelledby="booked" className="mt-8">
        <h2 id="booked" className="mb-2 text-xl font-semibold">
          Already booked
        </h2>
        {availability === undefined ? <LoadingMessage /> : <BookedRanges ranges={blockedRanges} />}
      </section>

      <section aria-labelledby="request" className="mt-8">
        <h2 id="request" className="mb-3 text-xl font-semibold">
          Request this tool
        </h2>
        {tool.isOwner ? (
          <p className="text-stone-600">You cannot borrow your own tool.</p>
        ) : tool.status === "archived" ? (
          <p className="text-stone-600">This listing was removed, so it cannot be requested.</p>
        ) : (
          <RequestForm toolId={toolId} blockedRanges={blockedRanges} />
        )}
      </section>
    </article>
  );
}
