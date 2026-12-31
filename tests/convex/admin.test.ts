import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "../../convex/_generated/api";
import { ada, bob, expectCode, makeAdmin, newConvex, root, signIn, validTool, type TestConvex } from "./helpers";

// Only Date is faked: the loan rules depend on "today", and convex-test needs the rest.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-01-10T12:00:00Z"));
});
afterEach(() => {
  vi.useRealTimers();
});

const carol = { subject: "user_carol", name: "Carol Danvers" };
const range = { startDate: "2027-01-12", endDate: "2027-01-14" };
// The fake clock ticks forward a little during a test, so timestamps are
// checked against the start of the day rather than for exact equality.
const START = new Date("2027-01-10T12:00:00Z").getTime();

async function setup() {
  const t = newConvex();
  const asAdmin = await makeAdmin(t, root);
  const asAda = await signIn(t, ada);
  const asBob = await signIn(t, bob);
  const asCarol = await signIn(t, carol);
  const toolId = await asAda.mutation(api.tools.create, validTool);
  return { t, asAdmin, asAda, asBob, asCarol, toolId };
}

async function userId(t: TestConvex, name: string) {
  return await t.run(async (ctx) => {
    const users = await ctx.db.query("users").collect();
    return users.find((user) => user.displayName === name)!._id;
  });
}

describe("admin functions reject everyone who is not an admin", () => {
  test("signed-out callers are UNAUTHENTICATED and ordinary users are FORBIDDEN", async () => {
    const { t, asAda, toolId } = await setup();
    const adaId = await userId(t, ada.name);

    await expectCode(t.query(api.admin.listLoans, {}), "UNAUTHENTICATED");
    await expectCode(t.query(api.admin.listUsers, {}), "UNAUTHENTICATED");
    await expectCode(t.mutation(api.admin.setTrustedLender, { userId: adaId, trusted: true }), "UNAUTHENTICATED");
    await expectCode(t.mutation(api.admin.removeListing, { toolId }), "UNAUTHENTICATED");

    await expectCode(asAda.query(api.admin.listLoans, {}), "FORBIDDEN");
    await expectCode(asAda.query(api.admin.listUsers, {}), "FORBIDDEN");
    await expectCode(asAda.mutation(api.admin.setTrustedLender, { userId: adaId, trusted: true }), "FORBIDDEN");
    await expectCode(asAda.mutation(api.admin.removeListing, { toolId }), "FORBIDDEN");
  });

  test("a user cannot give themselves the trusted badge, and nothing changes", async () => {
    const { t, asBob } = await setup();
    const bobId = await userId(t, bob.name);

    await expectCode(asBob.mutation(api.admin.setTrustedLender, { userId: bobId, trusted: true }), "FORBIDDEN");

    const row = await t.run(async (ctx) => await ctx.db.get("users", bobId));
    expect(row?.isTrustedLender).toBe(false);
  });
});

describe("admin.setTrustedLender", () => {
  test("grants then revokes the badge, and records when it was granted", async () => {
    const { t, asAdmin, asAda } = await setup();
    const adaId = await userId(t, ada.name);

    await asAdmin.mutation(api.admin.setTrustedLender, { userId: adaId, trusted: true });
    expect(await asAda.query(api.users.current, {})).toMatchObject({ isTrustedLender: true });
    const granted = await t.run(async (ctx) => await ctx.db.get("users", adaId));
    expect(granted?.trustedAt).toBeGreaterThanOrEqual(START);

    await asAdmin.mutation(api.admin.setTrustedLender, { userId: adaId, trusted: false });
    expect(await asAda.query(api.users.current, {})).toMatchObject({ isTrustedLender: false });
    const revoked = await t.run(async (ctx) => await ctx.db.get("users", adaId));
    expect(revoked?.trustedAt).toBeUndefined();
  });

  test("shows up as the owner's badge on their tools", async () => {
    const { t, asAdmin, asBob } = await setup();
    await asAdmin.mutation(api.admin.setTrustedLender, { userId: await userId(t, ada.name), trusted: true });

    const tools = await asBob.query(api.tools.listActive, {});

    expect(tools[0]?.ownerIsTrustedLender).toBe(true);
  });

  test("answers NOT_FOUND for a user that does not exist", async () => {
    const { t, asAdmin } = await setup();
    const adaId = await userId(t, ada.name);
    await t.run(async (ctx) => await ctx.db.delete("users", adaId));

    await expectCode(asAdmin.mutation(api.admin.setTrustedLender, { userId: adaId, trusted: true }), "NOT_FOUND");
  });
});

describe("admin.listUsers", () => {
  test("returns display names, roles and flags, with no token identifier", async () => {
    const { asAdmin } = await setup();

    const users = await asAdmin.query(api.admin.listUsers, {});

    expect(users).toHaveLength(4);
    for (const user of users) {
      expect(Object.keys(user).sort()).toEqual(["_id", "displayName", "isTrustedLender", "role"]);
    }
  });
});

describe("admin.listLoans", () => {
  test("shows every loan between other people, with an explicit projection", async () => {
    const { asAdmin, asBob, toolId } = await setup();
    await asBob.mutation(api.loans.request, { toolId, ...range });

    const loans = await asAdmin.query(api.admin.listLoans, {});

    expect(loans).toHaveLength(1);
    expect(loans[0]).toMatchObject({ borrowerName: bob.name, lenderName: ada.name, status: "pending" });
    expect(loans[0]).not.toHaveProperty("borrowerId");
    expect(loans[0]).not.toHaveProperty("lenderId");
  });

  test("can filter by status", async () => {
    const { asAdmin, asAda, asBob, toolId } = await setup();
    const first = await asBob.mutation(api.loans.request, { toolId, ...range });
    await asBob.mutation(api.loans.request, { toolId: await asAda.mutation(api.tools.create, validTool), ...range });
    await asAda.mutation(api.loans.decline, { loanId: first });

    expect(await asAdmin.query(api.admin.listLoans, {})).toHaveLength(2);
    expect(await asAdmin.query(api.admin.listLoans, { status: "declined" })).toHaveLength(1);
    expect(await asAdmin.query(api.admin.listLoans, { status: "approved" })).toHaveLength(0);
  });
});

describe("admin.removeListing", () => {
  test("archives the tool and records that an admin did it", async () => {
    const { t, asAdmin, toolId } = await setup();

    const result = await asAdmin.mutation(api.admin.removeListing, { toolId });

    expect(result).toEqual({ declined: 0 });
    const tool = await t.run(async (ctx) => await ctx.db.get("tools", toolId));
    expect(tool).toMatchObject({ status: "archived", archivedBy: "admin" });
    expect(tool?.archivedAt).toBeGreaterThanOrEqual(START);
  });

  test("declines pending requests as listing_removed and queues loan.declined for the borrower", async () => {
    const { t, asAdmin, asBob, asCarol, toolId } = await setup();
    const bobLoan = await asBob.mutation(api.loans.request, { toolId, ...range });
    const carolLoan = await asCarol.mutation(api.loans.request, { toolId, startDate: "2027-01-20", endDate: "2027-01-21" });

    const result = await asAdmin.mutation(api.admin.removeListing, { toolId });

    expect(result).toEqual({ declined: 2 });
    const bobId = await userId(t, bob.name);
    await t.run(async (ctx) => {
      for (const loanId of [bobLoan, carolLoan]) {
        const loan = await ctx.db.get("loans", loanId);
        expect(loan).toMatchObject({ status: "declined", declineReason: "listing_removed" });
        expect(loan?.decidedAt).toBeGreaterThanOrEqual(START);
      }
      const declinedEvent = await ctx.db
        .query("automationEvents")
        .withIndex("by_eventId", (q) => q.eq("eventId", `loan.declined:${bobLoan}`))
        .unique();
      expect(declinedEvent).toMatchObject({ type: "loan.declined", recipientId: bobId, state: "pending" });
    });
  });

  test("keeps approved loans, so the lender can still confirm the return", async () => {
    const { t, asAdmin, asAda, asBob, toolId } = await setup();
    const loanId = await asBob.mutation(api.loans.request, { toolId, ...range });
    await asAda.mutation(api.loans.approve, { loanId });

    await asAdmin.mutation(api.admin.removeListing, { toolId });

    const loan = await t.run(async (ctx) => await ctx.db.get("loans", loanId));
    expect(loan?.status).toBe("approved");
    await asAda.mutation(api.loans.markReturned, { loanId });
    const returned = await t.run(async (ctx) => await ctx.db.get("loans", loanId));
    expect(returned?.status).toBe("returned");
  });

  test("a removed tool accepts no new requests", async () => {
    const { asAdmin, asBob, toolId } = await setup();
    await asAdmin.mutation(api.admin.removeListing, { toolId });

    await expectCode(asBob.mutation(api.loans.request, { toolId, ...range }), "NOT_FOUND");
  });

  test("running it twice is harmless and keeps the first timestamp", async () => {
    const { t, asAdmin, asBob, toolId } = await setup();
    await asBob.mutation(api.loans.request, { toolId, ...range });
    await asAdmin.mutation(api.admin.removeListing, { toolId });
    const firstArchivedAt = (await t.run(async (ctx) => await ctx.db.get("tools", toolId)))?.archivedAt;
    vi.setSystemTime(new Date("2027-01-10T13:00:00Z"));

    const again = await asAdmin.mutation(api.admin.removeListing, { toolId });

    expect(again).toEqual({ declined: 0 });
    const tool = await t.run(async (ctx) => await ctx.db.get("tools", toolId));
    expect(tool?.archivedAt).toBe(firstArchivedAt);
    const events = await t.run(async (ctx) => await ctx.db.query("automationEvents").collect());
    expect(events.filter((event) => event.type === "loan.declined")).toHaveLength(1);
  });

  test("answers NOT_FOUND for a tool that does not exist", async () => {
    const { t, asAdmin, toolId } = await setup();
    await t.run(async (ctx) => await ctx.db.delete("tools", toolId));

    await expectCode(asAdmin.mutation(api.admin.removeListing, { toolId }), "NOT_FOUND");
  });
});

describe("admins have no implicit power over loans", () => {
  test("an admin who is not the lender cannot approve, decline or return", async () => {
    const { asAdmin, asBob, toolId } = await setup();
    const loanId = await asBob.mutation(api.loans.request, { toolId, ...range });

    await expectCode(asAdmin.mutation(api.loans.approve, { loanId }), "FORBIDDEN");
    await expectCode(asAdmin.mutation(api.loans.decline, { loanId }), "FORBIDDEN");
    await expectCode(asAdmin.mutation(api.loans.markReturned, { loanId }), "FORBIDDEN");
  });
});

describe("admin automation screen reads", () => {
  async function failEvent(t: TestConvex, type: "loan.requested" | "loan.approved", lastAttemptAt: number) {
    await t.run(async (ctx) => {
      const row = (await ctx.db.query("automationEvents").collect()).find((event) => event.type === type)!;
      await ctx.db.patch("automationEvents", row._id, {
        state: "failed",
        attempts: 5,
        lastAttemptAt,
        nextAttemptAt: lastAttemptAt,
        lastError: { code: "HTTP_500", message: "n8n answered 500" },
      });
    });
  }

  test("signed-out callers are UNAUTHENTICATED and ordinary users are FORBIDDEN", async () => {
    const { t, asAda } = await setup();

    await expectCode(t.query(api.admin.listFailedEvents, {}), "UNAUTHENTICATED");
    await expectCode(t.query(api.admin.listWorkflowFailures, {}), "UNAUTHENTICATED");
    await expectCode(asAda.query(api.admin.listFailedEvents, {}), "FORBIDDEN");
    await expectCode(asAda.query(api.admin.listWorkflowFailures, {}), "FORBIDDEN");
  });

  test("listFailedEvents returns only failed events, newest first, without recipient or loan", async () => {
    const { t, asAdmin, asAda, asBob, toolId } = await setup();
    const loanId = await asBob.mutation(api.loans.request, { toolId, ...range });
    await asAda.mutation(api.loans.approve, { loanId });
    // Two events exist (requested, approved), both pending. Only fail one first.
    await failEvent(t, "loan.requested", START + 1000);

    const onlyOne = await asAdmin.query(api.admin.listFailedEvents, {});
    expect(onlyOne.map((event) => event.type)).toEqual(["loan.requested"]);

    await failEvent(t, "loan.approved", START + 5000);
    const both = await asAdmin.query(api.admin.listFailedEvents, {});
    expect(both.map((event) => event.type)).toEqual(["loan.approved", "loan.requested"]);
    expect(Object.keys(both[0]!).sort()).toEqual(
      ["attempts", "eventId", "lastAttemptAt", "lastError", "occurredAt", "type"].sort(),
    );
    expect(both[0]).toMatchObject({ eventId: `loan.approved:${loanId}`, attempts: 5, lastError: { code: "HTTP_500" } });
  });

  test("listFailedEvents is empty when nothing failed", async () => {
    const { asAdmin, asBob, toolId } = await setup();
    await asBob.mutation(api.loans.request, { toolId, ...range });

    expect(await asAdmin.query(api.admin.listFailedEvents, {})).toEqual([]);
  });

  test("listWorkflowFailures returns the newest reports first, without the document ID", async () => {
    const { t, asAdmin } = await setup();
    await t.run(async (ctx) => {
      for (const [executionId, occurredAt] of [["101", START + 1000], ["102", START + 2000]] as const) {
        await ctx.db.insert("workflowFailures", {
          workflowName: "B daily overdue",
          executionId,
          lastNode: "Write back",
          message: "Request failed",
          occurredAt,
        });
      }
    });

    const rows = await asAdmin.query(api.admin.listWorkflowFailures, {});

    expect(rows.map((row) => row.executionId)).toEqual(["102", "101"]);
    expect(Object.keys(rows[0]!).sort()).toEqual(["executionId", "lastNode", "message", "occurredAt", "workflowName"]);
  });
});
