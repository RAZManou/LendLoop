"use client";

import { useQuery } from "convex/react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { OwnerLine } from "@/components/tools/OwnerLine";
import { BookedRanges, RequestForm } from "@/components/tools/RequestForm";
import { AvailabilityBadge } from "@/components/ui/AvailabilityBadge";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { Icon } from "@/components/ui/Icon";
import { LoadingMessage } from "@/components/ui/StateMessage";
import { cardClass, linkClass } from "@/components/ui/styles";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { addDays, LOAN_MAX_ADVANCE_DAYS } from "@/convex/lib/loanRules";
import { CATEGORY_LABELS, CONDITION_LABELS } from "@/lib/categories";
import { browserToday, formatDate } from "@/lib/loanForm";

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
      <Link href="/tools" className={`inline-flex items-center gap-1.5 text-sm ${linkClass}`}>
        <Icon name="arrowLeft" className="size-4" />
        All tools
      </Link>

      <header className={`${cardClass} mt-4 flex flex-col gap-5 p-6 sm:flex-row sm:items-start`}>
        <CategoryIcon category={tool.category} size="lg" />
        <div className="min-w-0">
          <h1 className="text-3xl font-bold tracking-tight text-stone-900">{tool.name}</h1>
          <p className="mt-1 text-stone-600">
            {CATEGORY_LABELS[tool.category]} · Condition: {CONDITION_LABELS[tool.condition]}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <AvailabilityBadge availability={tool.availability} />
            {tool.availability.state === "available" && tool.availability.nextBookingStart && (
              <span className="text-sm text-stone-600">Next booking starts {formatDate(tool.availability.nextBookingStart)}</span>
            )}
          </div>
          <div className="mt-3">
            <OwnerLine ownerName={tool.ownerName} isOwner={tool.isOwner} ownerIsTrustedLender={tool.ownerIsTrustedLender} />
          </div>
        </div>
      </header>

      <div className="mt-8 grid gap-8 md:grid-cols-[1fr_22rem]">
        <div className="grid content-start gap-8">
          <section aria-labelledby="about">
            <h2 id="about" className="mb-2 text-xl font-semibold">
              About this tool
            </h2>
            {/* The description is plain text. React escapes it, so it cannot inject markup. */}
            <p className="max-w-prose whitespace-pre-line text-stone-800">
              {tool.description === "" ? "The lender did not add a description." : tool.description}
            </p>
          </section>

          <section aria-labelledby="booked">
            <h2 id="booked" className="text-xl font-semibold">
              Already booked
            </h2>
            <p className="mb-3 mt-1 text-sm text-stone-600">Approved loans. Your dates cannot overlap these.</p>
            {availability === undefined ? <LoadingMessage /> : <BookedRanges ranges={blockedRanges} />}
          </section>
        </div>

        <section aria-labelledby="request" className={`${cardClass} self-start p-5`}>
          <h2 id="request" className="mb-3 text-xl font-semibold">
            Request this tool
          </h2>
          {tool.isOwner ? (
            <Note>You cannot borrow your own tool. Requests from neighbors appear in Incoming.</Note>
          ) : tool.status === "archived" ? (
            <Note>This listing was removed, so it cannot be requested.</Note>
          ) : (
            <RequestForm toolId={toolId} blockedRanges={blockedRanges} />
          )}
        </section>
      </div>
    </article>
  );
}

function Note({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 text-sm text-stone-600">
      <Icon name="info" className="mt-0.5 size-4 text-stone-500" />
      <span>{children}</span>
    </p>
  );
}
