"use client";

import { useMutation } from "convex/react";
import { useState } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Icon, type IconName } from "@/components/ui/Icon";
import { ResultMessage } from "@/components/ui/StateMessage";
import { buttonClass, secondaryButtonClass } from "@/components/ui/styles";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { lenderActionError, type LenderAction } from "@/lib/loanActions";
import { useAction } from "@/lib/useAction";

const COPY: Record<LenderAction, { button: string; icon: IconName; title: string; body: (borrower: string) => string; confirm: string }> = {
  approve: {
    button: "Approve",
    icon: "check",
    title: "Approve this request?",
    body: (borrower) => `${borrower} will be told the tool is theirs for these dates, and nobody else can book them.`,
    confirm: "Approve",
  },
  decline: {
    button: "Decline",
    icon: "x",
    title: "Decline this request?",
    body: (borrower) => `${borrower} will be told you declined. This cannot be undone.`,
    confirm: "Decline",
  },
  return: {
    button: "Mark returned",
    icon: "undo",
    title: "Confirm the tool is back?",
    body: () => "The loan will be closed and the tool is free again. This cannot be undone.",
    confirm: "Confirm return",
  },
};

// The lender's buttons for one loan. Every action asks first, because none
// can be undone. Convex re-checks that the caller is the lender.
export function LoanActions({
  loanId,
  status,
  borrowerName,
}: {
  loanId: Id<"loans">;
  status: "pending" | "approved" | "declined" | "returned";
  borrowerName: string;
}) {
  const approve = useMutation(api.loans.approve);
  const decline = useMutation(api.loans.decline);
  const markReturned = useMutation(api.loans.markReturned);
  const [asking, setAsking] = useState<LenderAction | null>(null);
  const { run, pending, error } = useAction();

  if (status !== "pending" && status !== "approved") {
    return null;
  }

  function confirm() {
    const action = asking;
    setAsking(null);
    if (action === null) {
      return;
    }
    void run(
      () => (action === "approve" ? approve({ loanId }) : action === "decline" ? decline({ loanId }) : markReturned({ loanId })),
      (caught) => lenderActionError(action, caught),
    );
  }

  const available: LenderAction[] = status === "pending" ? ["approve", "decline"] : ["return"];

  // `relative` lifts the buttons above the card's stretched link.
  return (
    <div className="relative">
      <div className="flex flex-wrap gap-2">
        {available.map((action) => (
          <button
            key={action}
            type="button"
            disabled={pending}
            onClick={() => setAsking(action)}
            className={action === "decline" ? secondaryButtonClass : buttonClass}
          >
            <Icon name={COPY[action].icon} className="size-4" />
            {pending ? "Working…" : COPY[action].button}
          </button>
        ))}
      </div>
      {error && (
        <div className="mt-2">
          <ResultMessage ok={false}>{error}</ResultMessage>
        </div>
      )}
      <ConfirmDialog
        open={asking !== null}
        title={asking === null ? "" : COPY[asking].title}
        confirmLabel={asking === null ? "" : COPY[asking].confirm}
        danger={asking === "decline"}
        onConfirm={confirm}
        onCancel={() => setAsking(null)}
      >
        {asking !== null && COPY[asking].body(borrowerName)}
      </ConfirmDialog>
    </div>
  );
}
