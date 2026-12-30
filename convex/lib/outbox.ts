import { internal } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";

type EventType = Doc<"automationEvents">["type"];

// Called from the same mutation that changes the loan, so the loan and its
// event commit together or not at all. The delivery job is scheduled in the
// same transaction too: a scheduled function only exists if the mutation commits.
// The event ID is `<type>:<loanId>`: each loan has each transition at most
// once, so the ID is unique and stays the same on every retry.
export async function insertOutboxEvent(
  ctx: MutationCtx,
  type: EventType,
  loan: Doc<"loans">,
  recipientId: Doc<"users">["_id"],
  now: number,
) {
  const eventId = `${type}:${loan._id}`;
  await ctx.db.insert("automationEvents", {
    eventId,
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
  await ctx.scheduler.runAfter(0, internal.outbox.deliverEvent, { eventId });
}
