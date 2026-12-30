import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { ada, bob, expectCode, newConvex, signIn, validTool, type TestConvex } from "./helpers";

// The loan needs dates inside the booking window, so the clock is pinned.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-01-10T12:00:00Z"));
});
afterEach(() => {
  vi.useRealTimers();
});

// n8n writes these rows in M4, so the tests insert them directly.
async function insertNotification(t: TestConvex, recipientName: string, loanId: Id<"loans">, message: string, at: number) {
  await t.run(async (ctx) => {
    const recipient = (await ctx.db.query("users").collect()).find((u) => u.displayName === recipientName);
    await ctx.db.insert("notifications", {
      idempotencyKey: `test:${message}`,
      kind: "request_event",
      loanId,
      recipientId: recipient!._id,
      message,
      channel: "mock",
      occurredAt: at,
      createdAt: at,
    });
  });
}

async function setup() {
  const t = newConvex();
  const asAda = await signIn(t, ada);
  const asBob = await signIn(t, bob);
  const toolId = await asAda.mutation(api.tools.create, validTool);
  const loanId = await asBob.mutation(api.loans.request, {
    toolId,
    startDate: "2027-01-12",
    endDate: "2027-01-14",
  });
  return { t, asAda, asBob, loanId };
}

describe("notifications.listMine", () => {
  test("rejects signed-out callers", async () => {
    const { t } = await setup();

    await expectCode(t.query(api.notifications.listMine, {}), "UNAUTHENTICATED");
  });

  test("IDOR: each user sees only their own rows, newest first", async () => {
    const { t, asAda, asBob, loanId } = await setup();
    await insertNotification(t, ada.name, loanId, "for ada, older", 1000);
    await insertNotification(t, ada.name, loanId, "for ada, newer", 2000);
    await insertNotification(t, bob.name, loanId, "for bob", 1500);

    const adas = await asAda.query(api.notifications.listMine, {});
    const bobs = await asBob.query(api.notifications.listMine, {});

    expect(adas.map((n) => n.message)).toEqual(["for ada, newer", "for ada, older"]);
    expect(bobs.map((n) => n.message)).toEqual(["for bob"]);
  });

  test("the projection holds no recipient, loan or idempotency key", async () => {
    const { t, asBob, loanId } = await setup();
    await insertNotification(t, bob.name, loanId, "for bob", 1500);

    const [row] = await asBob.query(api.notifications.listMine, {});

    expect(Object.keys(row!).sort()).toEqual(["_id", "kind", "message", "occurredAt"]);
  });

  test("is empty for a user with no notifications", async () => {
    const { asAda } = await setup();

    expect(await asAda.query(api.notifications.listMine, {})).toEqual([]);
  });
});
