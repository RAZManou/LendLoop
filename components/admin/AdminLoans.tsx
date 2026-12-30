"use client";

import { useQuery } from "convex/react";
import Link from "next/link";
import { useState } from "react";
import { LoanStatusBadge } from "@/components/ui/LoanStatusBadge";
import { EmptyMessage, LoadingMessage } from "@/components/ui/StateMessage";
import { fieldClass } from "@/components/ui/styles";
import { api } from "@/convex/_generated/api";
import { formatDate } from "@/lib/loanForm";

const ALL = "all";
type Filter = "pending" | "approved" | "declined" | "returned" | typeof ALL;

export function AdminLoans() {
  const [status, setStatus] = useState<Filter>(ALL);
  // The filter runs in Convex (an index on status), not in the browser.
  const loans = useQuery(api.admin.listLoans, status === ALL ? {} : { status });

  return (
    <section aria-labelledby="admin-loans">
      <h2 id="admin-loans" className="mb-3 text-xl font-semibold">
        All loans
      </h2>
      <label className="mb-4 flex max-w-xs flex-col gap-1 text-sm font-medium">
        Status
        <select value={status} onChange={(event) => setStatus(event.target.value as Filter)} className={fieldClass}>
          <option value={ALL}>All statuses</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="declined">Declined</option>
          <option value="returned">Returned</option>
        </select>
      </label>
      {loans === undefined ? (
        <LoadingMessage>Loading loans…</LoadingMessage>
      ) : loans.length === 0 ? (
        <EmptyMessage>{status === ALL ? "No loans yet." : "No loans with this status."}</EmptyMessage>
      ) : (
        <>
          <p aria-live="polite" className="mb-3 text-sm text-stone-600">
            {loans.length} {loans.length === 1 ? "loan" : "loans"}
          </p>
          <ul className="grid gap-3 sm:grid-cols-2">
            {loans.map((loan) => (
              <li key={loan._id} className="rounded-lg border border-stone-200 bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h3 className="font-medium">
                    <Link href={`/tools/${loan.toolId}`} className="hover:underline">
                      {loan.toolName}
                    </Link>
                  </h3>
                  <LoanStatusBadge status={loan.status} isOverdue={loan.isOverdue} />
                </div>
                <p className="mt-1 text-sm text-stone-600">
                  {loan.borrowerName} borrows from {loan.lenderName}
                </p>
                <p className="text-sm text-stone-600">
                  {formatDate(loan.startDate)} to {formatDate(loan.endDate)}
                </p>
                {loan.status === "declined" && (
                  <p className="text-sm text-stone-600">
                    {loan.declineReason === "listing_removed" ? "The listing was removed." : "The lender declined this request."}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
