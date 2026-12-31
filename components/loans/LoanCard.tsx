import Link from "next/link";
import { LoanActions } from "@/components/loans/LoanActions";
import { Detail } from "@/components/ui/Detail";
import { LoanStatusBadge } from "@/components/ui/LoanStatusBadge";
import { cardClass } from "@/components/ui/styles";
import type { Id } from "@/convex/_generated/dataModel";
import { lengthInDays } from "@/convex/lib/loanRules";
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

const WHO = {
  borrower: (loan: LoanCardData) => `Lent by ${loan.lenderName}`,
  lender: (loan: LoanCardData) => `Asked by ${loan.borrowerName}`,
  admin: (loan: LoanCardData) => `${loan.borrowerName} borrows from ${loan.lenderName}`,
};

const OVERDUE = {
  borrower: () => "The last day has passed. Please bring the tool back to its lender.",
  lender: (loan: LoanCardData) => `The last day has passed. Ask ${loan.borrowerName} to bring it back, then confirm the return.`,
  admin: () => "The last day has passed. The lender confirms the return once the tool is back.",
};

// One loan, seen by the borrower ("My requests"), the lender ("Incoming") or
// an admin ("All loans"). Only the lender's view gets the action buttons.
export function LoanCard({ loan, as }: { loan: LoanCardData; as: "borrower" | "lender" | "admin" }) {
  const days = lengthInDays(loan);
  return (
    <li className={`${cardClass} p-4`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="font-semibold text-stone-900">
          <Link href={`/tools/${loan.toolId}`} className="hover:underline focus-visible:outline-2 focus-visible:outline-brand-700">
            {loan.toolName}
          </Link>
        </h3>
        <LoanStatusBadge status={loan.status} isOverdue={loan.isOverdue} />
      </div>
      <div className="mt-3 grid gap-1.5 text-sm text-stone-600">
        <Detail icon="user">{WHO[as](loan)}</Detail>
        <Detail icon="calendar">
          {formatDate(loan.startDate)} to {formatDate(loan.endDate)} · {days} {days === 1 ? "day" : "days"}
        </Detail>
        {loan.status === "declined" && (
          <Detail icon="info">
            {loan.declineReason === "listing_removed" ? "The listing was removed." : "The lender declined this request."}
          </Detail>
        )}
        {loan.isOverdue && <Detail icon="alert">{OVERDUE[as](loan)}</Detail>}
      </div>
      {as === "lender" && <LoanActions loanId={loan._id} status={loan.status} borrowerName={loan.borrowerName} />}
    </li>
  );
}
