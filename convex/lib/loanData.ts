import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";

// Approved loans are the open ones: returning a loan changes its status. So
// this set stays small, and the bound is a safety net, not a page size.
const APPROVED_LOANS_LIMIT = 100;

// Reading this index range is what makes concurrent approvals safe: Convex
// re-runs a mutation if another one changed what it read here.
export async function approvedLoansForTool(ctx: QueryCtx, toolId: Id<"tools">): Promise<Doc<"loans">[]> {
  return await ctx.db
    .query("loans")
    .withIndex("by_tool_status", (q) => q.eq("toolId", toolId).eq("status", "approved"))
    .take(APPROVED_LOANS_LIMIT);
}
