import { describe, expect, test } from "vitest";
import {
  parseFailureBody,
  parseNotificationBody,
  parseOverdueListBody,
  parseReminderBody,
} from "../../convex/lib/automationBodies";

describe("parseNotificationBody", () => {
  const valid = { version: 1, eventId: "loan.approved:abc", message: "Approved." };

  test("accepts the contract shape", () => {
    expect(parseNotificationBody(valid)).toEqual({ eventId: "loan.approved:abc", message: "Approved." });
  });

  test.each([
    ["an unknown field", { ...valid, recipient: "someone" }],
    ["a missing field", { version: 1, eventId: "x" }],
    ["a wrong version", { ...valid, version: 2 }],
    ["an empty message", { ...valid, message: "" }],
    ["a message over 500 characters", { ...valid, message: "x".repeat(501) }],
    ["a non-string event ID", { ...valid, eventId: 7 }],
    ["an array", [valid]],
    ["null", null],
    ["a string", "text"],
  ])("rejects %s", (_name, input) => {
    expect(parseNotificationBody(input)).toBeNull();
  });
});

describe("parseOverdueListBody", () => {
  test("accepts a null cursor and a limit from 1 to 100", () => {
    expect(parseOverdueListBody({ version: 1, cursor: null, limit: 1 })).toEqual({ cursor: null, limit: 1 });
    expect(parseOverdueListBody({ version: 1, cursor: "abc", limit: 100 })).toEqual({ cursor: "abc", limit: 100 });
  });

  test.each([
    ["limit 0", { version: 1, cursor: null, limit: 0 }],
    ["limit 101", { version: 1, cursor: null, limit: 101 }],
    ["a fractional limit", { version: 1, cursor: null, limit: 1.5 }],
    ["a string limit", { version: 1, cursor: null, limit: "5" }],
    ["a missing cursor", { version: 1, limit: 5 }],
    ["a numeric cursor", { version: 1, cursor: 3, limit: 5 }],
    ["a client-sent date", { version: 1, cursor: null, limit: 5, today: "2027-01-01" }],
  ])("rejects %s", (_name, input) => {
    expect(parseOverdueListBody(input)).toBeNull();
  });
});

describe("parseReminderBody", () => {
  test("accepts the contract shape and rejects extras", () => {
    expect(parseReminderBody({ version: 1, loanRef: "j57a", message: "Due." })).toEqual({ loanRef: "j57a", message: "Due." });
    expect(parseReminderBody({ version: 1, loanRef: "j57a", message: "Due.", recipientRef: "k1" })).toBeNull();
  });
});

describe("parseFailureBody", () => {
  const valid = { version: 1, workflowName: "Flow", executionId: "12", lastNode: "Write back", message: "HTTP 503" };

  test("accepts the contract shape", () => {
    expect(parseFailureBody(valid)).toEqual({
      workflowName: "Flow",
      executionId: "12",
      lastNode: "Write back",
      message: "HTTP 503",
    });
  });

  test.each([
    ["a stack trace field", { ...valid, stack: "at x" }],
    ["a workflow name over 120 characters", { ...valid, workflowName: "w".repeat(121) }],
    ["an execution ID over 64 characters", { ...valid, executionId: "1".repeat(65) }],
  ])("rejects %s", (_name, input) => {
    expect(parseFailureBody(input)).toBeNull();
  });
});
