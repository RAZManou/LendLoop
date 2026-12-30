import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireLender, requireUser } from "./lib/auth";
import { appError } from "./lib/errors";
import { approvedLoansForTool } from "./lib/loanData";
import {
  areLoanDatesValid,
  canTransition,
  isOverdue,
  MAX_PENDING_PER_BORROWER,
  overlaps,
  todayUtc,
} from "./lib/loanRules";
import { loansOfParticipant, loanView, toLoanView } from "./lib/loanView";
import { insertOutboxEvent } from "./lib/outbox";
import { automationEventState, automationEventType } from "./lib/validators";

// The borrower is the caller and the lender is the tool's owner. Neither is
// an argument, so a client cannot request in someone else's name or pick who
// approves. "Today" is the server's UTC date, never a client value.
export const request = mutation({
  args: { toolId: v.id("tools"), startDate: v.string(), endDate: v.string() },
  returns: v.id("loans"),
  handler: async (ctx, args) => {
    const borrower = await requireUser(ctx);
    const tool = await ctx.db.get("tools", args.toolId);
    // Archived tools answer like missing ones, as in `tools.get`.
    if (tool === null || tool.status !== "active") {
      throw appError("NOT_FOUND");
    }
    if (tool.ownerId === borrower._id) {
      throw appError("FORBIDDEN");
    }
    const now = Date.now();
    if (!areLoanDatesValid(args, todayUtc(now))) {
      throw appError("INVALID_INPUT");
    }

    // Capped at 10 per borrower, so reading 10 rows is exact, not a sample.
    const pending = await ctx.db
      .query("loans")
      .withIndex("by_borrower_status", (q) => q.eq("borrowerId", borrower._id).eq("status", "pending"))
      .take(MAX_PENDING_PER_BORROWER);
    if (pending.some((loan) => loan.toolId === tool._id)) {
      throw appError("CONFLICT");
    }
    if (pending.length >= MAX_PENDING_PER_BORROWER) {
      throw appError("LIMIT_REACHED");
    }

    const approved = await approvedLoansForTool(ctx, tool._id);
    if (approved.some((loan) => overlaps(loan, args))) {
      throw appError("CONFLICT");
    }

    const loanId = await ctx.db.insert("loans", {
      toolId: tool._id,
      borrowerId: borrower._id,
      lenderId: tool.ownerId,
      startDate: args.startDate,
      endDate: args.endDate,
      status: "pending",
      createdAt: now,
      updatedAt: now,
    });
    const loan = (await ctx.db.get("loans", loanId))!;
    await insertOutboxEvent(ctx, "loan.requested", loan, tool.ownerId, now);
    return loanId;
  },
});

export const approve = mutation({
  args: { loanId: v.id("loans") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { loan } = await requireLender(ctx, args.loanId);
    if (!canTransition(loan.status, "approved")) {
      throw appError("INVALID_TRANSITION");
    }
    const tool = await ctx.db.get("tools", loan.toolId);
    if (tool === null || tool.status !== "active") {
      throw appError("CONFLICT");
    }
    const now = Date.now();
    const today = todayUtc(now);
    // A request whose start date has passed is stale: the lender declines it.
    if (loan.startDate < today) {
      throw appError("CONFLICT");
    }

    // This read is what serializes racing approvals: if another approval
    // commits first, Convex re-runs this mutation and the overlap shows up.
    const approved = await approvedLoansForTool(ctx, tool._id);
    // Someone still holds the tool past its due date, so we cannot promise it.
    if (approved.some((other) => isOverdue(other, today))) {
      throw appError("CONFLICT");
    }
    if (approved.some((other) => overlaps(other, loan))) {
      throw appError("CONFLICT");
    }

    await ctx.db.patch("loans", loan._id, { status: "approved", decidedAt: now, updatedAt: now });
    await insertOutboxEvent(ctx, "loan.approved", loan, loan.borrowerId, now);
    return null;
  },
});

export const decline = mutation({
  args: { loanId: v.id("loans") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { loan } = await requireLender(ctx, args.loanId);
    if (!canTransition(loan.status, "declined")) {
      throw appError("INVALID_TRANSITION");
    }
    const now = Date.now();
    await ctx.db.patch("loans", loan._id, {
      status: "declined",
      declineReason: "lender",
      decidedAt: now,
      updatedAt: now,
    });
    await insertOutboxEvent(ctx, "loan.declined", loan, loan.borrowerId, now);
    return null;
  },
});

// The lender confirms the physical return. There is no tool-status check:
// an open loan on an archived tool can always be closed.
export const markReturned = mutation({
  args: { loanId: v.id("loans") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { loan } = await requireLender(ctx, args.loanId);
    if (!canTransition(loan.status, "returned")) {
      throw appError("INVALID_TRANSITION");
    }
    const now = Date.now();
    await ctx.db.patch("loans", loan._id, { status: "returned", returnedAt: now, updatedAt: now });
    await insertOutboxEvent(ctx, "loan.returned", loan, loan.borrowerId, now);
    return null;
  },
});

// "My requests": loans where the caller is the borrower.
export const listMine = query({
  args: {},
  returns: v.array(loanView),
  handler: async (ctx) => {
    const viewer = await requireUser(ctx);
    const loans = await loansOfParticipant(ctx, "borrower", viewer._id);
    const today = todayUtc(Date.now());
    return await Promise.all(loans.map((loan) => toLoanView(ctx, loan, viewer._id, today)));
  },
});

// "Incoming requests": loans on the caller's tools.
export const listIncoming = query({
  args: {},
  returns: v.array(loanView),
  handler: async (ctx) => {
    const viewer = await requireUser(ctx);
    const loans = await loansOfParticipant(ctx, "lender", viewer._id);
    const today = todayUtc(Date.now());
    return await Promise.all(loans.map((loan) => toLoanView(ctx, loan, viewer._id, today)));
  },
});

// Only the two people on the loan, or an admin, may read it. Anyone else gets
// FORBIDDEN, so a guessed loan ID reveals nothing beyond "it exists".
export const get = query({
  args: { loanId: v.id("loans") },
  returns: loanView,
  handler: async (ctx, args) => {
    const viewer = await requireUser(ctx);
    const loan = await ctx.db.get("loans", args.loanId);
    if (loan === null) {
      throw appError("NOT_FOUND");
    }
    const isParticipant = loan.borrowerId === viewer._id || loan.lenderId === viewer._id;
    if (!isParticipant && viewer.role !== "admin") {
      throw appError("FORBIDDEN");
    }
    return await toLoanView(ctx, loan, viewer._id, todayUtc(Date.now()));
  },
});

// The outbox rows of one loan, so the vertical-slice page can show that each
// action wrote one. Same access rule as `get`. The projection leaves out the
// recipient, the event ID and error details: those are for admins and n8n.
// A loan has each transition at most once, so four rows is the ceiling.
export const listEvents = query({
  args: { loanId: v.id("loans") },
  returns: v.array(
    v.object({
      type: automationEventType,
      state: automationEventState,
      attempts: v.number(),
      occurredAt: v.number(),
    }),
  ),
  handler: async (ctx, args) => {
    const viewer = await requireUser(ctx);
    const loan = await ctx.db.get("loans", args.loanId);
    if (loan === null) {
      throw appError("NOT_FOUND");
    }
    const isParticipant = loan.borrowerId === viewer._id || loan.lenderId === viewer._id;
    if (!isParticipant && viewer.role !== "admin") {
      throw appError("FORBIDDEN");
    }
    const events = await ctx.db
      .query("automationEvents")
      .withIndex("by_loan", (q) => q.eq("loanId", loan._id))
      .take(10);
    return events
      .map((event) => ({
        type: event.type,
        state: event.state,
        attempts: event.attempts,
        occurredAt: event.occurredAt,
      }))
      .sort((a, b) => a.occurredAt - b.occurredAt);
  },
});
