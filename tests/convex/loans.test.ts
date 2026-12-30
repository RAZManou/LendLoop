import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { ada, bob, expectCode, makeAdmin, newConvex, root, signIn, validTool, type TestConvex } from "./helpers";

const carol = { subject: "user_carol", name: "Carol Danvers" };

// Only Date is faked: the rules depend on "today", and convex-test needs the rest.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-01-10T12:00:00Z"));
});
afterEach(() => {
  vi.useRealTimers();
});

async function setup() {
  const t = newConvex();
  const asAda = await signIn(t, ada);
  const asBob = await signIn(t, bob);
  const asCarol = await signIn(t, carol);
  const toolId = await asAda.mutation(api.tools.create, validTool);
  return { t, asAda, asBob, asCarol, toolId };
}

const jan = (from: number, to: number) => ({
  startDate: `2027-01-${String(from).padStart(2, "0")}`,
  endDate: `2027-01-${String(to).padStart(2, "0")}`,
});

async function events(t: TestConvex) {
  return await t.run(async (ctx) => {
    const rows = await ctx.db.query("automationEvents").collect();
    return rows.map((row) => ({ ...row }));
  });
}

async function loanRow(t: TestConvex, loanId: Id<"loans">) {
  return await t.run(async (ctx) => await ctx.db.get("loans", loanId));
}

async function userId(t: TestConvex, name: string) {
  return await t.run(async (ctx) => {
    const users = await ctx.db.query("users").collect();
    return users.find((user) => user.displayName === name)!._id;
  });
}

describe("signed-out callers", () => {
  test("every loan mutation rejects them", async () => {
    const { t, asBob, toolId } = await setup();
    const loanId = await asBob.mutation(api.loans.request, { toolId, ...jan(12, 14) });

    await expectCode(t.mutation(api.loans.request, { toolId, ...jan(12, 14) }), "UNAUTHENTICATED");
    await expectCode(t.mutation(api.loans.approve, { loanId }), "UNAUTHENTICATED");
    await expectCode(t.mutation(api.loans.decline, { loanId }), "UNAUTHENTICATED");
    await expectCode(t.mutation(api.loans.markReturned, { loanId }), "UNAUTHENTICATED");
    await expectCode(t.query(api.tools.checkAvailability, { toolId, ...jan(12, 14) }), "UNAUTHENTICATED");
  });
});

describe("loans.request", () => {
  test("creates a pending loan for the caller, with the tool's owner as lender", async () => {
    const { t, asBob, toolId } = await setup();

    const loanId = await asBob.mutation(api.loans.request, { toolId, ...jan(12, 14) });

    const loan = await loanRow(t, loanId);
    expect(loan).toMatchObject({
      status: "pending",
      startDate: "2027-01-12",
      endDate: "2027-01-14",
      borrowerId: await userId(t, bob.name),
      lenderId: await userId(t, ada.name),
    });
  });

  test("writes a loan.requested event for the lender in the same transaction", async () => {
    const { t, asBob, toolId } = await setup();

    const loanId = await asBob.mutation(api.loans.request, { toolId, ...jan(12, 14) });

    const rows = await events(t);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      eventId: `loan.requested:${loanId}`,
      type: "loan.requested",
      loanId,
      recipientId: await userId(t, ada.name),
      state: "pending",
      attempts: 0,
    });
  });

  test("an owner cannot borrow their own tool", async () => {
    const { asAda, toolId } = await setup();
    await expectCode(asAda.mutation(api.loans.request, { toolId, ...jan(12, 14) }), "FORBIDDEN");
  });

  test.each([
    ["a start in the past", jan(9, 12)],
    ["a reversed range", jan(14, 12)],
    ["31 days", { startDate: "2027-01-10", endDate: "2027-02-09" }],
    ["a start beyond 180 days", { startDate: "2027-07-20", endDate: "2027-07-21" }],
    ["an impossible date", { startDate: "2027-02-30", endDate: "2027-03-01" }],
    ["free text", { startDate: "next monday", endDate: "friday" }],
  ])("rejects %s", async (_label, dates) => {
    const { t, asBob, toolId } = await setup();
    await expectCode(asBob.mutation(api.loans.request, { toolId, ...dates }), "INVALID_INPUT");
    expect(await events(t)).toHaveLength(0);
  });

  test("accepts a request that starts today", async () => {
    const { asBob, toolId } = await setup();
    await asBob.mutation(api.loans.request, { toolId, ...jan(10, 10) });
  });

  test("an archived tool answers NOT_FOUND", async () => {
    const { asAda, asBob, toolId } = await setup();
    await asAda.mutation(api.tools.archive, { toolId });
    await expectCode(asBob.mutation(api.loans.request, { toolId, ...jan(12, 14) }), "NOT_FOUND");
  });

  test("a second pending request on the same tool is a CONFLICT", async () => {
    const { asBob, toolId } = await setup();
    await asBob.mutation(api.loans.request, { toolId, ...jan(12, 14) });
    await expectCode(asBob.mutation(api.loans.request, { toolId, ...jan(20, 22) }), "CONFLICT");
  });

  test("a borrower can have at most 10 open pending requests", async () => {
    const { asAda, asBob } = await setup();
    for (let i = 0; i < 10; i++) {
      const toolId = await asAda.mutation(api.tools.create, { ...validTool, name: `Tool number ${i}` });
      await asBob.mutation(api.loans.request, { toolId, ...jan(12, 14) });
    }
    const extra = await asAda.mutation(api.tools.create, { ...validTool, name: "One tool too many" });
    await expectCode(asBob.mutation(api.loans.request, { toolId: extra, ...jan(12, 14) }), "LIMIT_REACHED");
  });

  test("pending requests may overlap each other", async () => {
    const { asBob, asCarol, toolId } = await setup();
    await asBob.mutation(api.loans.request, { toolId, ...jan(12, 14) });
    await asCarol.mutation(api.loans.request, { toolId, ...jan(13, 15) });
  });

  test("a range overlapping an approved loan is rejected, an adjacent one is not", async () => {
    const { asAda, asBob, asCarol, toolId } = await setup();
    const loanId = await asBob.mutation(api.loans.request, { toolId, ...jan(12, 14) });
    await asAda.mutation(api.loans.approve, { loanId });

    await expectCode(asCarol.mutation(api.loans.request, { toolId, ...jan(14, 16) }), "CONFLICT");
    await asCarol.mutation(api.loans.request, { toolId, ...jan(15, 16) });
  });
});

describe("loans.approve", () => {
  test("approves a pending loan and writes a loan.approved event for the borrower", async () => {
    const { t, asAda, asBob, toolId } = await setup();
    const loanId = await asBob.mutation(api.loans.request, { toolId, ...jan(12, 14) });

    await asAda.mutation(api.loans.approve, { loanId });

    expect(await loanRow(t, loanId)).toMatchObject({ status: "approved", decidedAt: expect.any(Number) });
    const approved = (await events(t)).find((row) => row.type === "loan.approved");
    expect(approved).toMatchObject({
      eventId: `loan.approved:${loanId}`,
      recipientId: await userId(t, bob.name),
      state: "pending",
    });
  });

  test("only the lender may approve: not the borrower, a stranger or an admin", async () => {
    const { t, asBob, asCarol, toolId } = await setup();
    const asRoot = await makeAdmin(t, root);
    const loanId = await asBob.mutation(api.loans.request, { toolId, ...jan(12, 14) });

    await expectCode(asBob.mutation(api.loans.approve, { loanId }), "FORBIDDEN");
    await expectCode(asCarol.mutation(api.loans.approve, { loanId }), "FORBIDDEN");
    await expectCode(asRoot.mutation(api.loans.approve, { loanId }), "FORBIDDEN");
    expect((await loanRow(t, loanId))?.status).toBe("pending");
  });

  test("approving twice is an INVALID_TRANSITION and writes no second event", async () => {
    const { t, asAda, asBob, toolId } = await setup();
    const loanId = await asBob.mutation(api.loans.request, { toolId, ...jan(12, 14) });
    await asAda.mutation(api.loans.approve, { loanId });

    await expectCode(asAda.mutation(api.loans.approve, { loanId }), "INVALID_TRANSITION");
    expect((await events(t)).filter((row) => row.type === "loan.approved")).toHaveLength(1);
  });

  test("a declined loan cannot be approved", async () => {
    const { asAda, asBob, toolId } = await setup();
    const loanId = await asBob.mutation(api.loans.request, { toolId, ...jan(12, 14) });
    await asAda.mutation(api.loans.decline, { loanId });
    await expectCode(asAda.mutation(api.loans.approve, { loanId }), "INVALID_TRANSITION");
  });

  test("a stale request, whose start date has passed, must be declined instead", async () => {
    const { t, asAda, asBob, toolId } = await setup();
    const loanId = await asBob.mutation(api.loans.request, { toolId, ...jan(12, 14) });

    vi.setSystemTime(new Date("2027-01-13T09:00:00Z"));

    await expectCode(asAda.mutation(api.loans.approve, { loanId }), "CONFLICT");
    expect((await loanRow(t, loanId))?.status).toBe("pending");
    await asAda.mutation(api.loans.decline, { loanId });
  });

  test("an overlapping approved loan blocks the approval", async () => {
    const { t, asAda, asBob, asCarol, toolId } = await setup();
    const first = await asBob.mutation(api.loans.request, { toolId, ...jan(12, 14) });
    const second = await asCarol.mutation(api.loans.request, { toolId, ...jan(14, 16) });
    await asAda.mutation(api.loans.approve, { loanId: first });

    await expectCode(asAda.mutation(api.loans.approve, { loanId: second }), "CONFLICT");
    expect((await loanRow(t, second))?.status).toBe("pending");
  });

  test("a non-overlapping loan can be approved next to an approved one", async () => {
    const { asAda, asBob, asCarol, toolId } = await setup();
    const first = await asBob.mutation(api.loans.request, { toolId, ...jan(12, 14) });
    const second = await asCarol.mutation(api.loans.request, { toolId, ...jan(15, 16) });
    await asAda.mutation(api.loans.approve, { loanId: first });
    await asAda.mutation(api.loans.approve, { loanId: second });
  });

  test("an overdue loan on the tool blocks any new approval, until it is returned", async () => {
    const { asAda, asBob, asCarol, toolId } = await setup();
    const first = await asBob.mutation(api.loans.request, { toolId, ...jan(10, 11) });
    await asAda.mutation(api.loans.approve, { loanId: first });
    // Carol asks for a later, non-overlapping range while Bob's loan is still fine.
    const second = await asCarol.mutation(api.loans.request, { toolId, ...jan(20, 22) });

    vi.setSystemTime(new Date("2027-01-12T09:00:00Z"));
    await expectCode(asAda.mutation(api.loans.approve, { loanId: second }), "CONFLICT");

    await asAda.mutation(api.loans.markReturned, { loanId: first });
    await asAda.mutation(api.loans.approve, { loanId: second });
  });

  test("a loan ending today is not overdue yet", async () => {
    const { asAda, asBob, asCarol, toolId } = await setup();
    const first = await asBob.mutation(api.loans.request, { toolId, ...jan(10, 11) });
    const second = await asCarol.mutation(api.loans.request, { toolId, ...jan(20, 22) });
    await asAda.mutation(api.loans.approve, { loanId: first });

    vi.setSystemTime(new Date("2027-01-11T23:00:00Z"));
    await asAda.mutation(api.loans.approve, { loanId: second });
  });

  test("an archived tool cannot receive a new approval", async () => {
    const { t, asAda, asBob, toolId } = await setup();
    const loanId = await asBob.mutation(api.loans.request, { toolId, ...jan(12, 14) });
    // The owner cannot archive with a pending loan, so simulate an admin removal.
    await t.run(async (ctx) => {
      await ctx.db.patch("tools", toolId, { status: "archived", archivedAt: Date.now(), archivedBy: "admin" });
    });
    await expectCode(asAda.mutation(api.loans.approve, { loanId }), "CONFLICT");
  });

  test("two racing approvals on overlapping ranges leave exactly one approved loan", async () => {
    const { t, asAda, asBob, asCarol, toolId } = await setup();
    const first = await asBob.mutation(api.loans.request, { toolId, ...jan(12, 15) });
    const second = await asCarol.mutation(api.loans.request, { toolId, ...jan(14, 17) });

    const results = await Promise.allSettled([
      asAda.mutation(api.loans.approve, { loanId: first }),
      asAda.mutation(api.loans.approve, { loanId: second }),
    ]);

    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.filter((r) => r.status === "rejected");
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason.data.code).toBe("CONFLICT");

    const statuses = await t.run(async (ctx) => (await ctx.db.query("loans").collect()).map((l) => l.status));
    expect(statuses.filter((s) => s === "approved")).toHaveLength(1);
    expect((await events(t)).filter((row) => row.type === "loan.approved")).toHaveLength(1);
  });

  test("two racing approvals of the same loan approve it once", async () => {
    const { t, asAda, asBob, toolId } = await setup();
    const loanId = await asBob.mutation(api.loans.request, { toolId, ...jan(12, 14) });

    const results = await Promise.allSettled([
      asAda.mutation(api.loans.approve, { loanId }),
      asAda.mutation(api.loans.approve, { loanId }),
    ]);

    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((await events(t)).filter((row) => row.type === "loan.approved")).toHaveLength(1);
  });
});

describe("loans.decline", () => {
  test("declines with reason lender and writes a loan.declined event for the borrower", async () => {
    const { t, asAda, asBob, toolId } = await setup();
    const loanId = await asBob.mutation(api.loans.request, { toolId, ...jan(12, 14) });

    await asAda.mutation(api.loans.decline, { loanId });

    expect(await loanRow(t, loanId)).toMatchObject({ status: "declined", declineReason: "lender" });
    const declined = (await events(t)).find((row) => row.type === "loan.declined");
    expect(declined).toMatchObject({
      eventId: `loan.declined:${loanId}`,
      recipientId: await userId(t, bob.name),
    });
  });

  test("only the lender may decline", async () => {
    const { t, asBob, asCarol, toolId } = await setup();
    const asRoot = await makeAdmin(t, root);
    const loanId = await asBob.mutation(api.loans.request, { toolId, ...jan(12, 14) });

    await expectCode(asBob.mutation(api.loans.decline, { loanId }), "FORBIDDEN");
    await expectCode(asCarol.mutation(api.loans.decline, { loanId }), "FORBIDDEN");
    await expectCode(asRoot.mutation(api.loans.decline, { loanId }), "FORBIDDEN");
  });

  test("an approved loan cannot be declined", async () => {
    const { asAda, asBob, toolId } = await setup();
    const loanId = await asBob.mutation(api.loans.request, { toolId, ...jan(12, 14) });
    await asAda.mutation(api.loans.approve, { loanId });
    await expectCode(asAda.mutation(api.loans.decline, { loanId }), "INVALID_TRANSITION");
  });
});

describe("loans.markReturned", () => {
  test("returns an approved loan and writes a loan.returned event for the borrower", async () => {
    const { t, asAda, asBob, toolId } = await setup();
    const loanId = await asBob.mutation(api.loans.request, { toolId, ...jan(12, 14) });
    await asAda.mutation(api.loans.approve, { loanId });

    await asAda.mutation(api.loans.markReturned, { loanId });

    expect(await loanRow(t, loanId)).toMatchObject({ status: "returned", returnedAt: expect.any(Number) });
    const returned = (await events(t)).find((row) => row.type === "loan.returned");
    expect(returned).toMatchObject({
      eventId: `loan.returned:${loanId}`,
      recipientId: await userId(t, bob.name),
    });
  });

  test("a pending loan cannot be returned, and a returned one cannot be returned again", async () => {
    const { asAda, asBob, toolId } = await setup();
    const loanId = await asBob.mutation(api.loans.request, { toolId, ...jan(12, 14) });
    await expectCode(asAda.mutation(api.loans.markReturned, { loanId }), "INVALID_TRANSITION");

    await asAda.mutation(api.loans.approve, { loanId });
    await asAda.mutation(api.loans.markReturned, { loanId });
    await expectCode(asAda.mutation(api.loans.markReturned, { loanId }), "INVALID_TRANSITION");
  });

  test("only the lender may confirm the return", async () => {
    const { asAda, asBob, asCarol, toolId } = await setup();
    const loanId = await asBob.mutation(api.loans.request, { toolId, ...jan(12, 14) });
    await asAda.mutation(api.loans.approve, { loanId });

    await expectCode(asBob.mutation(api.loans.markReturned, { loanId }), "FORBIDDEN");
    await expectCode(asCarol.mutation(api.loans.markReturned, { loanId }), "FORBIDDEN");
  });

  test("works on an archived tool, so open loans can always be closed", async () => {
    const { t, asAda, asBob, toolId } = await setup();
    const loanId = await asBob.mutation(api.loans.request, { toolId, ...jan(12, 14) });
    await asAda.mutation(api.loans.approve, { loanId });
    await t.run(async (ctx) => {
      await ctx.db.patch("tools", toolId, { status: "archived", archivedAt: Date.now(), archivedBy: "admin" });
    });

    await asAda.mutation(api.loans.markReturned, { loanId });
    expect((await loanRow(t, loanId))?.status).toBe("returned");
  });
});

describe("outbox", () => {
  test("a full lifecycle writes one event per transition, each with a unique event ID", async () => {
    const { t, asAda, asBob, asCarol, toolId } = await setup();
    const kept = await asBob.mutation(api.loans.request, { toolId, ...jan(12, 14) });
    const refused = await asCarol.mutation(api.loans.request, { toolId, ...jan(20, 22) });
    await asAda.mutation(api.loans.approve, { loanId: kept });
    await asAda.mutation(api.loans.decline, { loanId: refused });
    await asAda.mutation(api.loans.markReturned, { loanId: kept });

    const rows = await events(t);
    expect(rows.map((row) => row.type).sort()).toEqual([
      "loan.approved",
      "loan.declined",
      "loan.requested",
      "loan.requested",
      "loan.returned",
    ]);
    expect(new Set(rows.map((row) => row.eventId)).size).toBe(rows.length);
  });

  test("a rejected transition leaves no event behind", async () => {
    const { t, asAda, asBob, asCarol, toolId } = await setup();
    const first = await asBob.mutation(api.loans.request, { toolId, ...jan(12, 14) });
    const second = await asCarol.mutation(api.loans.request, { toolId, ...jan(13, 15) });
    await asAda.mutation(api.loans.approve, { loanId: first });
    const before = (await events(t)).length;

    await expectCode(asAda.mutation(api.loans.approve, { loanId: second }), "CONFLICT");

    expect(await events(t)).toHaveLength(before);
  });
});

describe("availability", () => {
  test("checkAvailability reports free and blocked ranges without borrower identity", async () => {
    const { asAda, asBob, asCarol, toolId } = await setup();
    const loanId = await asBob.mutation(api.loans.request, { toolId, ...jan(12, 14) });
    await asAda.mutation(api.loans.approve, { loanId });

    const free = await asCarol.query(api.tools.checkAvailability, { toolId, ...jan(15, 16) });
    expect(free).toEqual({ available: true, blockedRanges: [{ startDate: "2027-01-12", endDate: "2027-01-14" }] });

    const taken = await asCarol.query(api.tools.checkAvailability, { toolId, ...jan(14, 16) });
    expect(taken.available).toBe(false);
  });

  test("checkAvailability rejects malformed ranges and hides archived tools from strangers", async () => {
    const { asAda, asBob, toolId } = await setup();
    await expectCode(
      asBob.query(api.tools.checkAvailability, { toolId, startDate: "soon", endDate: "later" }),
      "INVALID_INPUT",
    );
    await expectCode(asBob.query(api.tools.checkAvailability, { toolId, ...jan(16, 15) }), "INVALID_INPUT");

    await asAda.mutation(api.tools.archive, { toolId });
    await expectCode(asBob.query(api.tools.checkAvailability, { toolId, ...jan(15, 16) }), "NOT_FOUND");
  });

  test("a tool shows as on loan while a loan covers today, and as available after the return", async () => {
    const { asAda, asBob, asCarol, toolId } = await setup();
    const loanId = await asBob.mutation(api.loans.request, { toolId, ...jan(10, 12) });
    await asAda.mutation(api.loans.approve, { loanId });

    expect((await asCarol.query(api.tools.get, { toolId })).availability).toEqual({
      state: "on_loan",
      until: "2027-01-12",
    });

    await asAda.mutation(api.loans.markReturned, { loanId });
    expect((await asCarol.query(api.tools.get, { toolId })).availability).toEqual({ state: "available" });
  });

  test("an upcoming booking keeps the tool available today", async () => {
    const { asAda, asBob, asCarol, toolId } = await setup();
    const loanId = await asBob.mutation(api.loans.request, { toolId, ...jan(20, 22) });
    await asAda.mutation(api.loans.approve, { loanId });

    expect((await asCarol.query(api.tools.listActive, {}))[0]?.availability).toEqual({
      state: "available",
      nextBookingStart: "2027-01-20",
    });
  });

  test("a tool past its due date shows as overdue", async () => {
    const { asAda, asBob, asCarol, toolId } = await setup();
    const loanId = await asBob.mutation(api.loans.request, { toolId, ...jan(10, 11) });
    await asAda.mutation(api.loans.approve, { loanId });

    vi.setSystemTime(new Date("2027-01-12T09:00:00Z"));

    expect((await asCarol.query(api.tools.get, { toolId })).availability).toEqual({
      state: "overdue",
      until: "2027-01-11",
    });
  });

  test("the public list leaves out tools that are on loan or overdue, and keeps name and category only", async () => {
    const { t, asAda, asBob, toolId } = await setup();
    await asAda.mutation(api.tools.create, { ...validTool, name: "Garden hose", category: "garden" });
    expect(await t.query(api.tools.listPublicAvailable, {})).toHaveLength(2);

    const loanId = await asBob.mutation(api.loans.request, { toolId, ...jan(10, 12) });
    await asAda.mutation(api.loans.approve, { loanId });

    const publicTools = await t.query(api.tools.listPublicAvailable, {});
    expect(publicTools).toEqual([{ name: "Garden hose", category: "garden" }]);
  });
});
