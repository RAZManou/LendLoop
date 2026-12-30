import { v } from "convex/values";
import { internalMutation, internalQuery, type MutationCtx } from "./_generated/server";
import { isOverdue, todayUtc } from "./lib/loanRules";

// Everything the signed `/automation/*` endpoints do (convex/http.ts). All of
// it is `internal*`: the HTTP layer has already verified the HMAC signature,
// so no browser can reach these functions.
//
// Each write-back runs in ONE mutation that first records the nonce, so a
// request that loses a race can never leave a nonce half-recorded
// (docs/automation-contracts.md §1, step 5).

const NONCE_PURGE_BATCH = 100;
const DAY_MS = 24 * 60 * 60 * 1000;

// Returns false when the nonce was already used, which means a replay.
async function recordNonce(ctx: MutationCtx, nonce: string, expiresAt: number): Promise<boolean> {
  const existing = await ctx.db
    .query("serviceNonces")
    .withIndex("by_nonce", (q) => q.eq("nonce", nonce))
    .first();
  if (existing !== null) {
    return false;
  }
  await ctx.db.insert("serviceNonces", { nonce, expiresAt });
  return true;
}

const nonceArgs = { nonce: v.string(), expiresAt: v.number() };

// Used on its own by the overdue list, which has no write to share a mutation with.
export const useNonce = internalMutation({
  args: nonceArgs,
  returns: v.boolean(),
  handler: async (ctx, args) => await recordNonce(ctx, args.nonce, args.expiresAt),
});

// Housekeeping: a nonce older than its expiry can no longer pass the
// freshness check, so keeping it protects nothing. Bounded per run.
export const purgeExpiredNonces = internalMutation({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    const expired = await ctx.db
      .query("serviceNonces")
      .withIndex("by_expiresAt", (q) => q.lt("expiresAt", Date.now()))
      .take(NONCE_PURGE_BATCH);
    for (const row of expired) {
      await ctx.db.delete("serviceNonces", row._id);
    }
    return expired.length;
  },
});

const replay = v.object({ status: v.literal("replay") });

// §3.1: Workflow A write-back. The recipient comes from the stored event and
// never from the request.
export const recordNotification = internalMutation({
  args: { ...nonceArgs, eventId: v.string(), message: v.string() },
  returns: v.union(
    replay,
    v.object({ status: v.literal("unknown_event") }),
    v.object({ status: v.union(v.literal("delivered"), v.literal("duplicate")), notificationId: v.id("notifications") }),
  ),
  handler: async (ctx, args) => {
    if (!(await recordNonce(ctx, args.nonce, args.expiresAt))) {
      return { status: "replay" as const };
    }
    const event = await ctx.db
      .query("automationEvents")
      .withIndex("by_eventId", (q) => q.eq("eventId", args.eventId))
      .unique();
    if (event === null) {
      return { status: "unknown_event" as const };
    }
    const existing = await ctx.db
      .query("notifications")
      .withIndex("by_idempotencyKey", (q) => q.eq("idempotencyKey", args.eventId))
      .unique();
    if (existing !== null) {
      return { status: "duplicate" as const, notificationId: existing._id };
    }
    const now = Date.now();
    const notificationId = await ctx.db.insert("notifications", {
      idempotencyKey: event.eventId,
      kind: "request_event",
      loanId: event.loanId,
      recipientId: event.recipientId,
      message: args.message,
      channel: "mock",
      occurredAt: event.occurredAt,
      createdAt: now,
    });
    // This write is the authoritative acknowledgement of delivery.
    await ctx.db.patch("automationEvents", event._id, {
      state: "delivered",
      deliveredAt: now,
      leaseExpiresAt: undefined,
      lastError: undefined,
      updatedAt: now,
    });
    return { status: "delivered" as const, notificationId };
  },
});

// §3.2: Workflow B fetch. `today` is computed here, never sent by the caller.
export const listOverdue = internalQuery({
  args: { cursor: v.union(v.string(), v.null()), limit: v.number() },
  returns: v.object({
    asOf: v.string(),
    items: v.array(
      v.object({ loanRef: v.string(), toolName: v.string(), endDate: v.string(), daysOverdue: v.number() }),
    ),
    nextCursor: v.union(v.string(), v.null()),
  }),
  handler: async (ctx, args) => {
    const today = todayUtc(Date.now());
    const page = await ctx.db
      .query("loans")
      .withIndex("by_status_endDate", (q) => q.eq("status", "approved").lt("endDate", today))
      .paginate({ cursor: args.cursor, numItems: args.limit });
    const items = [];
    for (const loan of page.page) {
      const tool = await ctx.db.get("tools", loan.toolId);
      items.push({
        loanRef: loan._id,
        // A tool row always exists (tools are archived, never deleted), but
        // an empty name is safer than a crash if that ever changes.
        toolName: tool?.name ?? "",
        endDate: loan.endDate,
        daysOverdue: Math.round((Date.parse(today) - Date.parse(loan.endDate)) / DAY_MS),
      });
    }
    return { asOf: today, items, nextCursor: page.isDone ? null : page.continueCursor };
  },
});

// §3.3: Workflow B write-back. One reminder per loan per UTC day.
export const recordReminder = internalMutation({
  args: { ...nonceArgs, loanRef: v.string(), message: v.string() },
  returns: v.union(
    replay,
    v.object({ status: v.union(v.literal("recorded"), v.literal("duplicate")) }),
    v.object({ status: v.literal("skipped"), reason: v.literal("not_overdue") }),
  ),
  handler: async (ctx, args) => {
    if (!(await recordNonce(ctx, args.nonce, args.expiresAt))) {
      return { status: "replay" as const };
    }
    const now = Date.now();
    const today = todayUtc(now);
    // Re-check at write time: the loan may have been returned since the fetch.
    const loanId = ctx.db.normalizeId("loans", args.loanRef);
    const loan = loanId === null ? null : await ctx.db.get("loans", loanId);
    if (loan === null || !isOverdue(loan, today)) {
      return { status: "skipped" as const, reason: "not_overdue" as const };
    }
    const idempotencyKey = `overdue:${loan._id}:${today}`;
    const existing = await ctx.db
      .query("reminders")
      .withIndex("by_idempotencyKey", (q) => q.eq("idempotencyKey", idempotencyKey))
      .unique();
    if (existing !== null) {
      return { status: "duplicate" as const };
    }
    const notificationId = await ctx.db.insert("notifications", {
      idempotencyKey,
      kind: "overdue_reminder",
      loanId: loan._id,
      recipientId: loan.borrowerId,
      message: args.message,
      channel: "mock",
      occurredAt: now,
      createdAt: now,
    });
    await ctx.db.insert("reminders", {
      loanId: loan._id,
      reminderDate: today,
      idempotencyKey,
      state: "sent",
      notificationId,
      sentAt: now,
    });
    return { status: "recorded" as const };
  },
});

// §3.4: the n8n error workflow reports a failed execution for the admins.
export const recordWorkflowFailure = internalMutation({
  args: {
    ...nonceArgs,
    workflowName: v.string(),
    executionId: v.string(),
    lastNode: v.string(),
    message: v.string(),
  },
  returns: v.union(replay, v.object({ status: v.literal("recorded") })),
  handler: async (ctx, args) => {
    if (!(await recordNonce(ctx, args.nonce, args.expiresAt))) {
      return { status: "replay" as const };
    }
    await ctx.db.insert("workflowFailures", {
      workflowName: args.workflowName,
      executionId: args.executionId,
      lastNode: args.lastNode,
      message: args.message,
      occurredAt: Date.now(),
    });
    return { status: "recorded" as const };
  },
});
