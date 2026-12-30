import { describe, expect, test } from "vitest";
import { internal } from "../../convex/_generated/api";
import { newConvex } from "./helpers";

describe("seed:run", () => {
  test("creates fictional users, tools and loans", async () => {
    const t = newConvex();

    const counts = await t.mutation(internal.seed.run, {});

    expect(counts).toEqual({ users: 3, tools: 7, loans: 5 });
    const rows = await t.run(async (ctx) => ({
      users: await ctx.db.query("users").collect(),
      events: await ctx.db.query("automationEvents").collect(),
    }));
    expect(rows.users.every((user) => user.tokenIdentifier.startsWith("seed|"))).toBe(true);
    expect(rows.users.every((user) => user.role === "user")).toBe(true);
    expect(rows.users.some((user) => user.isTrustedLender)).toBe(true);
    // Seeded history must not queue notifications.
    expect(rows.events).toEqual([]);
  });

  test("running it twice creates nothing the second time", async () => {
    const t = newConvex();
    await t.mutation(internal.seed.run, {});

    const second = await t.mutation(internal.seed.run, {});

    expect(second).toEqual({ users: 0, tools: 0, loans: 0 });
    const total = await t.run(async (ctx) => (await ctx.db.query("tools").collect()).length);
    expect(total).toBe(7);
  });

  test("gives the demo one current, one overdue and one pending loan", async () => {
    const t = newConvex();
    await t.mutation(internal.seed.run, {});

    const loans = await t.run(async (ctx) => await ctx.db.query("loans").collect());
    const today = new Date().toISOString().slice(0, 10);

    const approved = loans.filter((loan) => loan.status === "approved");
    expect(approved.some((loan) => loan.startDate <= today && today <= loan.endDate)).toBe(true);
    expect(approved.some((loan) => loan.endDate < today)).toBe(true);
    expect(loans.some((loan) => loan.status === "pending" && loan.startDate >= today)).toBe(true);
  });
});
