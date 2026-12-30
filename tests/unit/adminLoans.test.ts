import { describe, expect, test } from "vitest";
import { countPendingByTool } from "../../lib/adminLoans";

describe("countPendingByTool", () => {
  test("counts only pending loans, per tool", () => {
    const counts = countPendingByTool([
      { toolId: "a", status: "pending" },
      { toolId: "a", status: "pending" },
      { toolId: "a", status: "approved" },
      { toolId: "b", status: "declined" },
      { toolId: "c", status: "pending" },
    ]);
    expect(counts.get("a")).toBe(2);
    expect(counts.get("b")).toBeUndefined();
    expect(counts.get("c")).toBe(1);
  });

  test("an empty list gives an empty map", () => {
    expect(countPendingByTool([]).size).toBe(0);
  });
});
