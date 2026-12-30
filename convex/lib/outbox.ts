import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";

type EventType = Doc<"automationEvents">["type"];

// Called from the same mutation that changes the loan, so the loan and its
// event commit together or not at all. Delivery to n8n is M4.
// The event ID is `<type>:<loanId>`: each loan has each transition at most
// once, so the ID is unique and stays the same on every retry.
export async function insertOutboxEvent(
  ctx: MutationCtx,
  type: EventType,
  loan: Doc<"loans">,
  recipientId: Doc<"users">["_id"],
  now: number,
) {
  await ctx.db.insert("automationEvents", {
    eventId: `${type}:${loan._id}`,
    type,
    loanId: loan._id,
    recipientId,
    state: "pending",
    attempts: 0,
    nextAttemptAt: now,
    occurredAt: now,
    createdAt: now,
    updatedAt: now,
  });
}
