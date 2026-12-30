import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { env, internalAction, internalMutation, type MutationCtx } from "./_generated/server";
import {
  backoffMs,
  buildEventPayload,
  classifyOutcome,
  errorMessage,
  LEASE_MS,
  MAX_ATTEMPTS,
  REQUEST_EVENTS_PATH,
  SEND_TIMEOUT_MS,
  type EventPayload,
  type TransportOutcome,
} from "./lib/outboxRules";
import { sha256Hex, sign, toHex } from "./lib/signing";
import { automationEventType } from "./lib/validators";

// Convex → n8n delivery of outbox rows (docs/automation-contracts.md §4).
// A scheduled action runs at most once and can crash, so the action never
// owns the state: it claims a row, sends, and reports back through
// mutations, and the recovery cron re-schedules anything left behind.

const RECOVERY_BATCH = 50;

const eventPayload = v.object({
  version: v.literal(1),
  eventId: v.string(),
  type: automationEventType,
  occurredAt: v.string(),
  loanRef: v.string(),
  recipientRef: v.string(),
  template: v.object({
    toolName: v.string(),
    startDate: v.string(),
    endDate: v.string(),
    reason: v.union(v.literal("listing_removed"), v.null()),
  }),
});

async function findEvent(ctx: MutationCtx, eventId: string) {
  return await ctx.db
    .query("automationEvents")
    .withIndex("by_eventId", (q) => q.eq("eventId", eventId))
    .unique();
}

async function markFailed(ctx: MutationCtx, event: Doc<"automationEvents">, code: string, now: number) {
  await ctx.db.patch("automationEvents", event._id, {
    state: "failed",
    leaseExpiresAt: undefined,
    lastError: { code, message: errorMessage(code) },
    updatedAt: now,
  });
}

// Goes back to `pending` with a later due time and schedules the next run.
// After the last allowed attempt the event fails instead of looping forever.
async function markRetry(ctx: MutationCtx, event: Doc<"automationEvents">, code: string, now: number) {
  if (event.attempts >= MAX_ATTEMPTS) {
    await markFailed(ctx, event, code, now);
    return;
  }
  const nextAttemptAt = now + backoffMs(event.attempts, Math.random());
  await ctx.db.patch("automationEvents", event._id, {
    state: "pending",
    nextAttemptAt,
    leaseExpiresAt: undefined,
    lastError: { code, message: errorMessage(code) },
    updatedAt: now,
  });
  await ctx.scheduler.runAt(nextAttemptAt, internal.outbox.deliverEvent, { eventId: event.eventId });
}

// Takes the row for one attempt. Only a `pending` row that is due can be
// claimed, so two runs for the same event (a retry and a recovery job, say)
// cannot both send: the second one sees `sending` and stops.
export const claimEvent = internalMutation({
  args: { eventId: v.string() },
  returns: v.union(eventPayload, v.null()),
  handler: async (ctx, args) => {
    const event = await findEvent(ctx, args.eventId);
    const now = Date.now();
    if (event === null || event.state !== "pending" || event.nextAttemptAt > now) {
      return null;
    }
    const loan = await ctx.db.get("loans", event.loanId);
    const tool = loan === null ? null : await ctx.db.get("tools", loan.toolId);
    if (loan === null || tool === null) {
      await markFailed(ctx, event, "data_missing", now);
      return null;
    }
    await ctx.db.patch("automationEvents", event._id, {
      state: "sending",
      attempts: event.attempts + 1,
      leaseExpiresAt: now + LEASE_MS,
      lastAttemptAt: now,
      updatedAt: now,
    });
    return buildEventPayload(event, loan, tool.name);
  },
});

// Stores what happened to one attempt. Delivery itself is recorded by the
// n8n write-back (the only authoritative acknowledgement), so a row that is no
// longer `sending` (already `delivered`, or recovered) is left alone.
export const recordAttempt = internalMutation({
  args: { eventId: v.string(), kind: v.union(v.literal("ok"), v.literal("retry"), v.literal("fatal")), code: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const event = await findEvent(ctx, args.eventId);
    if (event === null || event.state !== "sending") {
      return null;
    }
    const now = Date.now();
    if (args.kind === "fatal") {
      await markFailed(ctx, event, args.code, now);
    } else {
      // "ok" with the row still `sending` means n8n answered 200 without
      // having written back: it broke the protocol, so we try again. The
      // write-back is idempotent, so the retry is harmless.
      await markRetry(ctx, event, args.kind === "ok" ? "ack_missing" : args.code, now);
    }
    return null;
  },
});

// Signs and sends one attempt. The nonce, timestamp and signature are new on
// every attempt; the body, and so the `eventId`, never change.
async function postSigned(url: string, secret: string, payload: EventPayload): Promise<TransportOutcome> {
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  const timestamp = String(Math.floor(Date.now() / 1000));
  const nonce = toHex(crypto.getRandomValues(new Uint8Array(16)));
  const signature = await sign(secret, {
    method: "POST",
    path: REQUEST_EVENTS_PATH,
    timestamp,
    nonce,
    bodySha256: await sha256Hex(bytes),
  });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SEND_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-lendloop-timestamp": timestamp,
        "x-lendloop-nonce": nonce,
        "x-lendloop-signature": signature,
      },
      body: bytes,
      // A redirect would forward the signed body somewhere nobody configured.
      redirect: "manual",
      signal: controller.signal,
    });
    // The status is all we use. The body could hold anything, so it is dropped.
    await response.body?.cancel().catch(() => undefined);
    return { status: response.status };
  } catch {
    return { error: controller.signal.aborted ? "timeout" : "network" };
  } finally {
    clearTimeout(timer);
  }
}

function isHttpUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value);
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}

export const deliverEvent = internalAction({
  args: { eventId: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const url = env.N8N_REQUEST_EVENTS_WEBHOOK_URL;
    const secret = env.LENDLOOP_TO_N8N_SECRET;
    if (url === undefined || secret === undefined || secret === "" || !isHttpUrl(url)) {
      // Nothing is claimed, so the row stays `pending` and is delivered as
      // soon as n8n is configured. The message holds no event data.
      console.error("Outbox delivery is not configured (N8N_REQUEST_EVENTS_WEBHOOK_URL, LENDLOOP_TO_N8N_SECRET)");
      return null;
    }
    const payload = await ctx.runMutation(internal.outbox.claimEvent, { eventId: args.eventId });
    if (payload === null) {
      return null;
    }
    const result = classifyOutcome(await postSigned(url, secret, payload));
    await ctx.runMutation(internal.outbox.recordAttempt, { eventId: args.eventId, ...result });
    return null;
  },
});

// Safety net for what the scheduler cannot guarantee: an action that crashed
// after claiming (its lease expired), and a job that was lost or never ran.
// Scheduling a row twice is harmless, because only one run can claim it.
export const recoverOutbox = internalMutation({
  args: {},
  returns: v.object({ unlocked: v.number(), scheduled: v.number() }),
  handler: async (ctx) => {
    const now = Date.now();
    const sending = await ctx.db
      .query("automationEvents")
      .withIndex("by_state_nextAttemptAt", (q) => q.eq("state", "sending"))
      .take(RECOVERY_BATCH);
    let unlocked = 0;
    for (const event of sending) {
      if (event.leaseExpiresAt !== undefined && event.leaseExpiresAt < now) {
        // Same path as a failed send: `failed` when the attempts are used up,
        // otherwise `pending` again after a backoff, with its own job.
        await markRetry(ctx, event, "lease_expired", now);
        unlocked++;
      }
    }
    const due = await ctx.db
      .query("automationEvents")
      .withIndex("by_state_nextAttemptAt", (q) => q.eq("state", "pending").lte("nextAttemptAt", now))
      .take(RECOVERY_BATCH);
    for (const event of due) {
      await ctx.scheduler.runAfter(0, internal.outbox.deliverEvent, { eventId: event.eventId });
    }
    return { unlocked, scheduled: due.length };
  },
});
