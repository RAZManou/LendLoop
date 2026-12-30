import { v } from "convex/values";
import { query } from "./_generated/server";
import { requireUser } from "./lib/auth";
import { notificationKind } from "./lib/validators";

const NOTIFICATION_LIMIT = 50;

// "Notifications": the caller's own mock notifications, newest first. The
// recipient is the caller, never an argument. n8n writes the rows through a
// signed endpoint (M4), so this file has no mutation. The projection leaves
// out the recipient, the loan and the idempotency key.
export const listMine = query({
  args: {},
  returns: v.array(
    v.object({
      _id: v.id("notifications"),
      kind: notificationKind,
      message: v.string(),
      occurredAt: v.number(),
    }),
  ),
  handler: async (ctx) => {
    const viewer = await requireUser(ctx);
    const rows = await ctx.db
      .query("notifications")
      .withIndex("by_recipient", (q) => q.eq("recipientId", viewer._id))
      .order("desc")
      .take(NOTIFICATION_LIMIT);
    return rows.map((row) => ({
      _id: row._id,
      kind: row.kind,
      message: row.message,
      occurredAt: row.occurredAt,
    }));
  },
});
