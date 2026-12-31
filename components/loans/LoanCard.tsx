import Link from "next/link";
import { LoanActions } from "@/components/loans/LoanActions";
import { Detail } from "@/components/ui/Detail";
import { CardArrow } from "@/components/ui/CardArrow";
import { LoanStatusBadge } from "@/components/ui/LoanStatusBadge";
import { interactiveCardClass, stretchedLinkClass } from "@/components/ui/styles";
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
// an admin ("All loans"). The whole card opens the tool. Only the lender's
// view gets the action buttons, which stay separate from that link.
export function LoanCard({ loan, as }: { loan: LoanCardData; as: "borrower" | "lender" | "admin" }) {
  const days = lengthInDays(loan);
  return (
    <li className={`${interactiveCardClass} group relative flex flex-col p-5`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-lg font-bold tracking-tight text-stone-900 transition-colors duration-150 group-hover:text-brand-800">
            <Link href={`/tools/${loan.toolId}`} className={stretchedLinkClass}>
              {loan.toolName}
            </Link>
          </h3>
          <p className="mt-0.5 text-sm text-stone-600">{WHO[as](loan)}</p>
        </div>
        <LoanStatusBadge status={loan.status} isOverdue={loan.isOverdue} />
      </div>
      <div className="mt-4 grid gap-1.5 text-sm text-stone-600">
        <Detail icon="calendar">
          <span className="font-medium text-stone-800">
            {formatDate(loan.startDate)} to {formatDate(loan.endDate)}
          </span>{" "}
          · {days} {days === 1 ? "day" : "days"}
        </Detail>
        {loan.status === "declined" && (
          <Detail icon="info">
            {loan.declineReason === "listing_removed" ? "The listing was removed." : "The lender declined this request."}
          </Detail>
        )}
        {loan.isOverdue && <Detail icon="alert">{OVERDUE[as](loan)}</Detail>}
      </div>
      <div className="mt-auto flex items-end justify-between gap-3 pt-5">
        {as === "lender" && <LoanActions loanId={loan._id} status={loan.status} borrowerName={loan.borrowerName} />}
        <CardArrow className="ml-auto" />
      </div>
    </li>
  );
}
