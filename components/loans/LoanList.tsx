"use client";

import { useQuery } from "convex/react";
import { LoanCard } from "@/components/loans/LoanCard";
import { EmptyMessage, LoadingMessage } from "@/components/ui/StateMessage";
import { api } from "@/convex/_generated/api";
import { groupLoans } from "@/lib/loanGroups";

const SECTIONS = {
  borrower: [
    { key: "pending", title: "Waiting for an answer" },
    { key: "approved", title: "Approved" },
    { key: "history", title: "History" },
  ],
  lender: [
    { key: "pending", title: "Needs your answer" },
    { key: "approved", title: "Lent out" },
    { key: "history", title: "History" },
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
    return (
      <EmptyMessage>
        {as === "borrower"
          ? "You have not requested anything yet. Browse All tools to ask for one."
          : "Nobody has asked for your tools yet."}
      </EmptyMessage>
    );
  }
  const groups = groupLoans(loans);
  return (
    <div className="grid gap-8">
      {SECTIONS[as].map(({ key, title }) =>
        groups[key].length === 0 ? null : (
          <section key={key} aria-labelledby={`loans-${key}`}>
            <h2 id={`loans-${key}`} className="mb-3 text-xl font-semibold">
              {title} <span className="text-base font-normal text-stone-500">({groups[key].length})</span>
            </h2>
            <ul className="grid gap-3 sm:grid-cols-2">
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
