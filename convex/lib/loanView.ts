import { v } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { isOverdue } from "./loanRules";
import { declineReason, loanStatus } from "./validators";

const LOAN_LIST_LIMIT = 100;
// Each status is read separately so a long history of returned loans cannot
// push the open ones out of the window.
const PER_STATUS_LIMIT = 50;
const STATUSES = ["pending", "approved", "declined", "returned"] as const;

// The shape every loan query returns. It carries display names so the UI needs
// no extra lookups, but never the borrower's or lender's ID or token.
export const loanView = v.object({
  _id: v.id("loans"),
  toolId: v.id("tools"),
  toolName: v.string(),
  borrowerName: v.string(),
  lenderName: v.string(),
  isBorrower: v.boolean(),
  isLender: v.boolean(),
  startDate: v.string(),
  endDate: v.string(),
  status: loanStatus,
  isOverdue: v.boolean(),
  declineReason: v.optional(declineReason),
  createdAt: v.number(),
  decidedAt: v.optional(v.number()),
  returnedAt: v.optional(v.number()),
});

// Optional fields are added only when present: a field set to `undefined`
// would not match the validator's "missing" meaning.
export async function toLoanView(
  ctx: QueryCtx,
  loan: Doc<"loans">,
  viewerId: Doc<"users">["_id"],
  today: string,
) {
  const [tool, borrower, lender] = await Promise.all([
    ctx.db.get("tools", loan.toolId),
    ctx.db.get("users", loan.borrowerId),
    ctx.db.get("users", loan.lenderId),
  ]);
  return {
    _id: loan._id,
    toolId: loan.toolId,
    toolName: tool?.name ?? "Removed tool",
    borrowerName: borrower?.displayName ?? "Neighbor",
    lenderName: lender?.displayName ?? "Neighbor",
    isBorrower: loan.borrowerId === viewerId,
    isLender: loan.lenderId === viewerId,
    startDate: loan.startDate,
    endDate: loan.endDate,
    status: loan.status,
    isOverdue: isOverdue(loan, today),
    createdAt: loan.createdAt,
    ...(loan.declineReason !== undefined && { declineReason: loan.declineReason }),
    ...(loan.decidedAt !== undefined && { decidedAt: loan.decidedAt }),
    ...(loan.returnedAt !== undefined && { returnedAt: loan.returnedAt }),
  };
}

// The caller's loans on one side of the relationship, newest first.
export async function loansOfParticipant(
  ctx: QueryCtx,
  side: "borrower" | "lender",
  userId: Doc<"users">["_id"],
): Promise<Doc<"loans">[]> {
  const perStatus = await Promise.all(
    STATUSES.map((status) =>
      side === "borrower"
        ? ctx.db
            .query("loans")
            .withIndex("by_borrower_status", (q) => q.eq("borrowerId", userId).eq("status", status))
            .order("desc")
            .take(PER_STATUS_LIMIT)
        : ctx.db
            .query("loans")
            .withIndex("by_lender_status", (q) => q.eq("lenderId", userId).eq("status", status))
            .order("desc")
            .take(PER_STATUS_LIMIT),
    ),
  );
  return perStatus
    .flat()
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, LOAN_LIST_LIMIT);
}
