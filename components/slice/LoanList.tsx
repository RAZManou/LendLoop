"use client";

import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { errorMessage } from "@/lib/errorMessage";

export function MyRequests() {
  const loans = useQuery(api.loans.listMine, {});
  return <Loans loans={loans} empty="You have not requested anything yet." />;
}

export function IncomingRequests() {
  const loans = useQuery(api.loans.listIncoming, {});
  return <Loans loans={loans} empty="Nobody has asked for your tools yet." />;
}

type LoanRows = (typeof api.loans.listMine)["_returnType"] | undefined;

function Loans({ loans, empty }: { loans: LoanRows; empty: string }) {
  if (loans === undefined) {
    return <p className="text-stone-500">Loading…</p>;
  }
  if (loans.length === 0) {
    return <p className="text-stone-500">{empty}</p>;
  }
  return (
    <ul className="grid gap-3">
      {loans.map((loan) => (
        <li key={loan._id} className="rounded-lg border border-stone-200 bg-white p-4">
          <p className="font-medium">{loan.toolName}</p>
          <p className="text-sm text-stone-600">
            {loan.isLender ? `Asked by ${loan.borrowerName}` : `From ${loan.lenderName}`} · {loan.startDate} to {loan.endDate} ·{" "}
            <span className="font-medium">{loan.status}</span>
            {loan.isOverdue && " (overdue)"}
          </p>
          {loan.isLender && <LenderActions loanId={loan._id} status={loan.status} />}
          <LoanEvents loanId={loan._id} />
        </li>
      ))}
    </ul>
  );
}

function LenderActions({ loanId, status }: { loanId: Id<"loans">; status: string }) {
  const approve = useMutation(api.loans.approve);
  const decline = useMutation(api.loans.decline);
  const markReturned = useMutation(api.loans.markReturned);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<unknown>) {
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  const button = "rounded-md border border-stone-300 bg-white px-3 py-1 text-sm hover:bg-stone-100";
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      {status === "pending" && (
        <>
          <button type="button" className={button} onClick={() => run(() => approve({ loanId }))}>
            Approve
          </button>
          <button type="button" className={button} onClick={() => run(() => decline({ loanId }))}>
            Decline
          </button>
        </>
      )}
      {status === "approved" && (
        <button type="button" className={button} onClick={() => run(() => markReturned({ loanId }))}>
          Mark returned
        </button>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

// The outbox rows this loan produced. Delivery to n8n comes in M4, so for now
// every row stays "pending".
function LoanEvents({ loanId }: { loanId: Id<"loans"> }) {
  const events = useQuery(api.loans.listEvents, { loanId });
  if (events === undefined || events.length === 0) {
    return null;
  }
  return (
    <ul aria-label="Outbox rows" className="mt-2 grid gap-1 border-t border-stone-100 pt-2 font-mono text-xs text-stone-600">
      {events.map((event) => (
        <li key={event.type}>
          outbox: {event.type} · {event.state} · attempts {event.attempts}
        </li>
      ))}
    </ul>
  );
}
