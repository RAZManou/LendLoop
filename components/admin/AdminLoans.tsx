"use client";

import { useQuery } from "convex/react";
import { useState } from "react";
import { LoanCard } from "@/components/loans/LoanCard";
import { EmptyMessage, LoadingMessage } from "@/components/ui/StateMessage";
import { labelClass, secondaryButtonClass, sectionHelpClass, sectionTitleClass } from "@/components/ui/styles";
import { Select } from "@/components/ui/Select";
import { api } from "@/convex/_generated/api";

const ALL = "all";
type Filter = "pending" | "approved" | "declined" | "returned" | typeof ALL;

export function AdminLoans() {
  const [status, setStatus] = useState<Filter>(ALL);
  // The filter runs in Convex (an index on status), not in the browser.
  const loans = useQuery(api.admin.listLoans, status === ALL ? {} : { status });

  return (
    <section aria-labelledby="admin-loans">
      <h2 id="admin-loans" className={sectionTitleClass}>
        All loans
      </h2>
      <p className={sectionHelpClass}>
        Every request on the platform. This view is read-only: only the lender approves, declines or confirms a
        return.
      </p>
      <label className={`mb-4 max-w-xs ${labelClass}`}>
        Status
        <Select value={status} onChange={(event) => setStatus(event.target.value as Filter)}>
          <option value={ALL}>All statuses</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="declined">Declined</option>
          <option value="returned">Returned</option>
        </Select>
      </label>
      {loans === undefined ? (
        <LoadingMessage>Loading loans…</LoadingMessage>
      ) : loans.length === 0 ? (
        status === ALL ? (
          <EmptyMessage>No loans yet. They appear here as soon as a neighbor requests a tool.</EmptyMessage>
        ) : (
          <EmptyMessage
            action={
              <button type="button" onClick={() => setStatus(ALL)} className={secondaryButtonClass}>
                Show all statuses
              </button>
            }
          >
            No loans with this status.
          </EmptyMessage>
        )
      ) : (
        <>
          <p aria-live="polite" className="mb-3 text-sm text-stone-600">
            {loans.length} {loans.length === 1 ? "loan" : "loans"}
          </p>
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {loans.map((loan) => (
              <LoanCard key={loan._id} loan={loan} as="admin" />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
