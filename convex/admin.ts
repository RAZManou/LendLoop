import { v } from "convex/values";
import { internal } from "./_generated/api";
import { mutation, query } from "./_generated/server";
import { requireAdmin } from "./lib/auth";
import { appError } from "./lib/errors";
import { loanView, toLoanView } from "./lib/loanView";
import { todayUtc } from "./lib/loanRules";
import { insertOutboxEvent } from "./lib/outbox";
import { automationEventType, loanStatus, userRole } from "./lib/validators";

const ADMIN_LIST_LIMIT = 100;
// The automation screen shows the newest rows only. A failure is rare, and a
// longer list would hide the ones that need action now.
const FAILURE_LIST_LIMIT = 50;
// One run declines at most this many requests. A tool has at most one pending
// request per borrower, so the cap is never reached in practice, and running
// the function again continues where it stopped.
const DECLINE_BATCH = 100;
const EVENT_ID_MAX = 128;

// Every function here starts with `requireAdmin`, which reads the role stored
// in Convex. Nothing the client sends can make it pass.

export const listLoans = query({
  args: { status: v.optional(loanStatus) },
  returns: v.array(loanView),
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const status = args.status;
    const loans =
      status === undefined
        ? await ctx.db.query("loans").order("desc").take(ADMIN_LIST_LIMIT)
        : await ctx.db
            .query("loans")
            .withIndex("by_status_endDate", (q) => q.eq("status", status))
            .order("desc")
            .take(ADMIN_LIST_LIMIT);
    const today = todayUtc(Date.now());
    return await Promise.all(loans.map((loan) => toLoanView(ctx, loan, admin._id, today)));
  },
});

// The admin needs user IDs to pick who gets the badge. Only the fields that
// screen needs are returned: no token identifier.
export const listUsers = query({
  args: {},
  returns: v.array(
    v.object({
      _id: v.id("users"),
      displayName: v.string(),
      role: userRole,
      isTrustedLender: v.boolean(),
    }),
  ),
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const users = await ctx.db.query("users").order("desc").take(ADMIN_LIST_LIMIT);
    return users.map((user) => ({
      _id: user._id,
      displayName: user.displayName,
      role: user.role,
      isTrustedLender: user.isTrustedLender,
    }));
  },
});

// Grants or revokes the badge. The target is an argument because an admin acts
// on someone else, but the role and the flag are only ever written here.
export const setTrustedLender = mutation({
  args: { userId: v.id("users"), trusted: v.boolean() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const user = await ctx.db.get("users", args.userId);
    if (user === null) {
      throw appError("NOT_FOUND");
    }
    if (user.isTrustedLender === args.trusted) {
      return null;
    }
    const now = Date.now();
    // Patching a field with `undefined` removes it, so revoking clears the date.
    await ctx.db.patch("users", user._id, {
      isTrustedLender: args.trusted,
      trustedAt: args.trusted ? now : undefined,
      updatedAt: now,
    });
    return null;
  },
});

// Moderation: archive any listing. Pending requests are declined by the system
// (the borrower is notified through the outbox). Approved loans are kept, so
// the lender can still confirm the return and no history is erased.
// Archiving comes first, so nobody can file a new request while we decline.
export const removeListing = mutation({
  args: { toolId: v.id("tools") },
  returns: v.object({ declined: v.number() }),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const tool = await ctx.db.get("tools", args.toolId);
    if (tool === null) {
      throw appError("NOT_FOUND");
    }
    const now = Date.now();
    if (tool.status === "active") {
      await ctx.db.patch("tools", tool._id, {
        status: "archived",
        archivedAt: now,
        archivedBy: "admin",
        updatedAt: now,
      });
    }

    const pending = await ctx.db
      .query("loans")
      .withIndex("by_tool_status", (q) => q.eq("toolId", tool._id).eq("status", "pending"))
      .take(DECLINE_BATCH);
    for (const loan of pending) {
      await ctx.db.patch("loans", loan._id, {
        status: "declined",
        declineReason: "listing_removed",
        decidedAt: now,
        updatedAt: now,
      });
      await insertOutboxEvent(ctx, "loan.declined", loan, loan.borrowerId, now);
    }
    return { declined: pending.length };
  },
});

// Terminal outbox failures, for the admin automation screen. Only what the
// screen needs: the event ID is a correlation ID (it is the argument of
// `replayEvent`), and the recipient and loan are left out on purpose.
export const listFailedEvents = query({
  args: {},
  returns: v.array(
    v.object({
      eventId: v.string(),
      type: automationEventType,
      attempts: v.number(),
      lastAttemptAt: v.optional(v.number()),
      lastError: v.optional(v.object({ code: v.string(), message: v.string() })),
      occurredAt: v.number(),
    }),
  ),
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const events = await ctx.db
      .query("automationEvents")
      .withIndex("by_state_nextAttemptAt", (q) => q.eq("state", "failed"))
      .order("desc")
      .take(FAILURE_LIST_LIMIT);
    return events.map((event) => ({
      eventId: event.eventId,
      type: event.type,
      attempts: event.attempts,
      lastAttemptAt: event.lastAttemptAt,
      lastError: event.lastError,
      occurredAt: event.occurredAt,
    }));
  },
});

// Reports from the n8n error workflow. They were sanitized when they were
// written, and the projection drops the document ID anyway.
export const listWorkflowFailures = query({
  args: {},
  returns: v.array(
    v.object({
      workflowName: v.string(),
      executionId: v.string(),
      lastNode: v.string(),
      message: v.string(),
      occurredAt: v.number(),
    }),
  ),
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const failures = await ctx.db.query("workflowFailures").withIndex("by_occurredAt").order("desc").take(FAILURE_LIST_LIMIT);
    return failures.map((failure) => ({
      workflowName: failure.workflowName,
      executionId: failure.executionId,
      lastNode: failure.lastNode,
      message: failure.message,
      occurredAt: failure.occurredAt,
    }));
  },
});

// Puts a `failed` outbox event back in the queue, for example after n8n was
// fixed. The `eventId` stays the same, so the write-back is still idempotent
// and a notification can never be created twice. The ID is an argument
// because the admin acts on an event that belongs to someone else.
export const replayEvent = mutation({
  args: { eventId: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    // A real event ID is far shorter. The bound keeps junk out of the index lookup.
    if (args.eventId.length < 1 || args.eventId.length > EVENT_ID_MAX) {
      throw appError("INVALID_INPUT");
    }
    const event = await ctx.db
      .query("automationEvents")
      .withIndex("by_eventId", (q) => q.eq("eventId", args.eventId))
      .unique();
    if (event === null) {
      throw appError("NOT_FOUND");
    }
    if (event.state !== "failed") {
      throw appError("CONFLICT");
    }
    const now = Date.now();
    await ctx.db.patch("automationEvents", event._id, {
      state: "pending",
      attempts: 0,
      nextAttemptAt: now,
      lastError: undefined,
      updatedAt: now,
    });
    await ctx.scheduler.runAfter(0, internal.outbox.deliverEvent, { eventId: event.eventId });
    return null;
  },
});
