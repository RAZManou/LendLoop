"use client";

import { useQuery } from "convex/react";
import Link from "next/link";
import { LoanCard } from "@/components/loans/LoanCard";
import { EmptyMessage, LoadingMessage } from "@/components/ui/StateMessage";
import { CountBadge } from "@/components/ui/CountBadge";
import { linkClass, sectionHelpClass, sectionTitleClass } from "@/components/ui/styles";
import { api } from "@/convex/_generated/api";
import { groupLoans } from "@/lib/loanGroups";

const SECTIONS = {
  borrower: [
    { key: "pending", title: "Waiting for an answer", help: "The lender has not answered these yet." },
    { key: "approved", title: "Approved", help: "These tools are yours for the dates shown. Bring each one back by its last day." },
    { key: "history", title: "History", help: "Finished loans and declined requests." },
  ],
  lender: [
    { key: "pending", title: "Needs your answer", help: "Approving books the dates for that neighbor. Declining frees them." },
    { key: "approved", title: "Lent out", help: "Confirm the return when a tool is back, so the next neighbor can borrow it." },
    { key: "history", title: "History", help: "Finished loans and declined requests." },
  ],
} as const;

// Both lists share one layout: three blocks by status. Which loans appear is
// decided by Convex (`listMine` or `listIncoming`), never by this component.
export function LoanList({ as }: { as: "borrower" | "lender" }) {
  const mine = useQuery(api.loans.listMine, as === "borrower" ? {} : "skip");
  const incoming = useQuery(api.loans.listIncoming, as === "lender" ? {} : "skip");
  const loans = as === "borrower" ? mine : incoming;

  if (loans === undefined) {
    return <LoadingMessage>Loading requests…</LoadingMessage>;
  }
  if (loans.length === 0) {
    return as === "borrower" ? (
      <EmptyMessage
        action={
          <Link href="/tools" className={linkClass}>
            Browse all tools
          </Link>
        }
      >
        You have not requested anything yet. Find a tool you need and pick your dates.
      </EmptyMessage>
    ) : (
      <EmptyMessage
        action={
          <Link href="/listings" className={linkClass}>
            Go to My listings
          </Link>
        }
      >
        Nobody has asked for your tools yet. Requests appear here as soon as a neighbor sends one.
      </EmptyMessage>
    );
  }
  const groups = groupLoans(loans);
  return (
    <div className="grid gap-10">
      {SECTIONS[as].map(({ key, title, help }) =>
        groups[key].length === 0 ? null : (
          <section key={key} aria-labelledby={`loans-${key}`}>
            <h2 id={`loans-${key}`} className={`flex items-center gap-2.5 ${sectionTitleClass}`}>
              {title} <CountBadge count={groups[key].length} />
            </h2>
            <p className={sectionHelpClass}>{help}</p>
            <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {groups[key].map((loan) => (
                <LoanCard key={loan._id} loan={loan} as={as} />
              ))}
            </ul>
          </section>
        ),
      )}
    </div>
  );
}
