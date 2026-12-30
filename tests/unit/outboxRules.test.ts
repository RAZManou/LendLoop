import { describe, expect, test } from "vitest";
import type { Id } from "../../convex/_generated/dataModel";
import { backoffMs, buildEventPayload, classifyOutcome, errorMessage } from "../../convex/lib/outboxRules";

describe("backoffMs", () => {
  test("grows by a factor of 4 from 30 s, with no jitter at the middle of the range", () => {
    expect([1, 2, 3, 4].map((attempts) => backoffMs(attempts, 0.5))).toEqual([30_000, 120_000, 480_000, 1_920_000]);
  });

  test("moves by at most ±20 %", () => {
    expect(backoffMs(1, 0)).toBe(24_000);
    expect(backoffMs(1, 0.999999)).toBe(36_000);
    expect(backoffMs(3, 0)).toBe(384_000);
  });
});

describe("classifyOutcome", () => {
  test.each([200, 201, 204])("%i is ok", (status) => {
    expect(classifyOutcome({ status })).toEqual({ kind: "ok", code: "ok" });
  });

  test.each([408, 429, 500, 502, 503, 504])("%i is retried", (status) => {
    expect(classifyOutcome({ status })).toEqual({ kind: "retry", code: `http_${status}` });
  });

  test.each([400, 401, 403, 404, 413, 422])("%i is not retried", (status) => {
    expect(classifyOutcome({ status })).toEqual({ kind: "fatal", code: `http_${status}` });
  });

  test("a redirect is not followed and not retried", () => {
    expect(classifyOutcome({ status: 302 })).toEqual({ kind: "fatal", code: "http_302" });
  });

  test("a timeout and a network error are retried", () => {
    expect(classifyOutcome({ error: "timeout" })).toEqual({ kind: "retry", code: "timeout" });
    expect(classifyOutcome({ error: "network" })).toEqual({ kind: "retry", code: "network" });
  });
});

describe("errorMessage", () => {
  test("is a fixed sentence for every code", () => {
    expect(errorMessage("http_503")).toBe("n8n answered with HTTP 503.");
    expect(errorMessage("timeout")).toBe("n8n did not answer in time.");
    expect(errorMessage("ack_missing")).toContain("not recorded");
  });
});

describe("buildEventPayload", () => {
  const event = {
    eventId: "loan.declined:loan1",
    type: "loan.declined" as const,
    occurredAt: Date.UTC(2027, 0, 4, 9, 12, 44, 120),
    loanId: "loan1" as Id<"loans">,
    recipientId: "user1" as Id<"users">,
  };
  const loan = { startDate: "2027-01-10", endDate: "2027-01-12" };

  test("follows the wire contract and holds only opaque IDs", () => {
    expect(buildEventPayload(event, { ...loan, declineReason: "lender" }, "Cordless drill")).toEqual({
      version: 1,
      eventId: "loan.declined:loan1",
      type: "loan.declined",
      occurredAt: "2027-01-04T09:12:44.120Z",
      loanRef: "loan1",
      recipientRef: "user1",
      template: { toolName: "Cordless drill", startDate: "2027-01-10", endDate: "2027-01-12", reason: null },
    });
  });

  test("carries the reason only for a declined event on a removed listing", () => {
    expect(buildEventPayload(event, { ...loan, declineReason: "listing_removed" }, "x").template.reason).toBe("listing_removed");
    expect(buildEventPayload({ ...event, type: "loan.approved" }, { ...loan, declineReason: "listing_removed" }, "x").template.reason).toBeNull();
  });
});
