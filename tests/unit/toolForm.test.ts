import { describe, expect, test } from "vitest";
import { groupLoans } from "../../lib/loanGroups";
import { describeToolProblem } from "../../lib/toolForm";

describe("describeToolProblem", () => {
  test("accepts a normal tool", () => {
    expect(describeToolProblem("Cordless drill", "18V")).toBeNull();
    expect(describeToolProblem("Ax", "")).toBeNull();
  });

  test("trims before counting, as the server does", () => {
    expect(describeToolProblem("  a ", "")).not.toBeNull();
    expect(describeToolProblem(`  ${"x".repeat(80)}  `, "")).toBeNull();
  });

  test("rejects a name that is too short or too long", () => {
    expect(describeToolProblem("a", "")).toMatch(/2 to 80/);
    expect(describeToolProblem("x".repeat(81), "")).toMatch(/2 to 80/);
  });

  test("rejects a description over 500 characters", () => {
    expect(describeToolProblem("Drill", "x".repeat(500))).toBeNull();
    expect(describeToolProblem("Drill", "x".repeat(501))).toMatch(/500/);
  });
});

describe("groupLoans", () => {
  test("splits by status and keeps the order inside each block", () => {
    const loans = [
      { id: 1, status: "returned" as const },
      { id: 2, status: "pending" as const },
      { id: 3, status: "approved" as const },
      { id: 4, status: "declined" as const },
      { id: 5, status: "pending" as const },
    ];

    const groups = groupLoans(loans);

    expect(groups.pending.map((l) => l.id)).toEqual([2, 5]);
    expect(groups.approved.map((l) => l.id)).toEqual([3]);
    expect(groups.history.map((l) => l.id)).toEqual([1, 4]);
  });
});
