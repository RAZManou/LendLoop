import type { Doc } from "../_generated/dataModel";

// Pure rules for delivering outbox events to n8n (docs/automation-contracts.md
// §4). Nothing here reads the clock, a random source or the network: the
// caller passes "now" and the random number, so each rule is unit-testable.

export const MAX_ATTEMPTS = 5;
export const LEASE_MS = 60_000;
// Above n8n's own worst case for Workflow A (4 write-back tries of 5 s plus
// 2 + 4 + 8 s of waiting = 34 s), so a slow-but-working run is not cut off.
export const SEND_TIMEOUT_MS = 40_000;
export const REQUEST_EVENTS_PATH = "/webhook/lendloop/request-events";

const BASE_BACKOFF_MS = 30_000;
const BACKOFF_FACTOR = 4;
const JITTER = 0.2;

// 30 s, 2 min, 8 min, 32 min for attempts 1 to 4, each moved by up to ±20 %
// so that a burst of failures does not retry in lockstep. `random` is in [0, 1).
export function backoffMs(attempts: number, random: number): number {
  const base = BASE_BACKOFF_MS * BACKOFF_FACTOR ** (attempts - 1);
  return Math.round(base * (1 + (random * 2 - 1) * JITTER));
}

export type AttemptKind = "ok" | "retry" | "fatal";
export type AttemptResult = { kind: AttemptKind; code: string };

// What n8n answered, or why there was no answer. `status` is the HTTP status.
export type TransportOutcome = { status: number } | { error: "timeout" | "network" };

// 4xx answers mean the request itself is wrong (bad signature, bad schema,
// unknown route), so sending it again cannot help. 408 and 429 are the two 4xx
// that say "try later". Redirects are not followed, so a 3xx is also fatal.
export function classifyOutcome(outcome: TransportOutcome): AttemptResult {
  if ("error" in outcome) {
    return { kind: "retry", code: outcome.error };
  }
  const { status } = outcome;
  if (status >= 200 && status < 300) {
    return { kind: "ok", code: "ok" };
  }
  if (status === 408 || status === 429 || status >= 500) {
    return { kind: "retry", code: `http_${status}` };
  }
  return { kind: "fatal", code: `http_${status}` };
}

// Short fixed texts, so `lastError` never holds a response body or a payload.
export function errorMessage(code: string): string {
  if (code === "timeout") return "n8n did not answer in time.";
  if (code === "network") return "n8n could not be reached.";
  if (code === "ack_missing") return "n8n answered OK but the notification was not recorded.";
  if (code === "lease_expired") return "The delivery attempt did not report back.";
  if (code === "data_missing") return "The loan or tool of this event no longer exists.";
  return `n8n answered with HTTP ${code.replace("http_", "")}.`;
}

type EventType = Doc<"automationEvents">["type"];

export type EventPayload = {
  version: 1;
  eventId: string;
  type: EventType;
  occurredAt: string;
  loanRef: string;
  recipientRef: string;
  template: {
    toolName: string;
    startDate: string;
    endDate: string;
    reason: "listing_removed" | null;
  };
};

// The wire body of contract §2. IDs are opaque and there is no name or email:
// n8n composes the message from `type` and `template`, and never picks the
// recipient.
export function buildEventPayload(
  event: Pick<Doc<"automationEvents">, "eventId" | "type" | "occurredAt" | "loanId" | "recipientId">,
  loan: Pick<Doc<"loans">, "startDate" | "endDate" | "declineReason">,
  toolName: string,
): EventPayload {
  return {
    version: 1,
    eventId: event.eventId,
    type: event.type,
    occurredAt: new Date(event.occurredAt).toISOString(),
    loanRef: event.loanId,
    recipientRef: event.recipientId,
    template: {
      toolName,
      startDate: loan.startDate,
      endDate: loan.endDate,
      reason: event.type === "loan.declined" && loan.declineReason === "listing_removed" ? "listing_removed" : null,
    },
  };
}
