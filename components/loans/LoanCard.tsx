import Link from "next/link";
import { LoanActions } from "@/components/loans/LoanActions";
import { LoanStatusBadge } from "@/components/ui/LoanStatusBadge";
import type { Id } from "@/convex/_generated/dataModel";
import { formatDate } from "@/lib/loanForm";

export type LoanCardData = {
  _id: Id<"loans">;
  toolId: string;
  toolName: string;
  borrowerName: string;
  lenderName: string;
  startDate: string;
  endDate: string;
  status: "pending" | "approved" | "declined" | "returned";
  isOverdue: boolean;
  declineReason?: "lender" | "listing_removed";
};

// One loan, seen by the borrower ("My requests") or by the lender
// ("Incoming"). Only the lender's view gets the action buttons.
export function LoanCard({ loan, as }: { loan: LoanCardData; as: "borrower" | "lender" }) {
  return (
    <li className="rounded-lg border border-stone-200 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="font-medium">
          <Link href={`/tools/${loan.toolId}`} className="hover:underline">
            {loan.toolName}
          </Link>
        </h3>
        <LoanStatusBadge status={loan.status} isOverdue={loan.isOverdue} />
      </div>
      <p className="mt-1 text-sm text-stone-600">
        {as === "lender" ? `Asked by ${loan.borrowerName}` : `From ${loan.lenderName}`}
      </p>
      <p className="text-sm text-stone-600">
        {formatDate(loan.startDate)} to {formatDate(loan.endDate)}
      </p>
      {loan.status === "declined" && (
        <p className="text-sm text-stone-600">
          {loan.declineReason === "listing_removed" ? "The listing was removed." : "The lender declined this request."}
        </p>
      )}
      {as === "lender" && <LoanActions loanId={loan._id} status={loan.status} borrowerName={loan.borrowerName} />}
    </li>
  );
}
