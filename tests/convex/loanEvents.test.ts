import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "../../convex/_generated/api";
import { ada, bob, expectCode, makeAdmin, newConvex, root, signIn, validTool } from "./helpers";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-01-10T12:00:00Z"));
});
afterEach(() => {
  vi.useRealTimers();
});

const carol = { subject: "user_carol", name: "Carol Danvers" };
const range = { startDate: "2027-01-12", endDate: "2027-01-14" };

async function setup() {
  const t = newConvex();
  const asAda = await signIn(t, ada);
  const asBob = await signIn(t, bob);
  const asCarol = await signIn(t, carol);
  const toolId = await asAda.mutation(api.tools.create, validTool);
  const loanId = await asBob.mutation(api.loans.request, { toolId, ...range });
  return { t, asAda, asBob, asCarol, loanId };
}

describe("loans.listEvents", () => {
  test("rejects signed-out callers", async () => {
    const { t, loanId } = await setup();

    await expectCode(t.query(api.loans.listEvents, { loanId }), "UNAUTHENTICATED");
  });

  test("shows one row per transition, oldest first, to both participants", async () => {
    const { asAda, asBob, loanId } = await setup();
    vi.setSystemTime(new Date("2027-01-10T13:00:00Z"));
    await asAda.mutation(api.loans.approve, { loanId });

    for (const client of [asAda, asBob]) {
      const events = await client.query(api.loans.listEvents, { loanId });
      expect(events.map((event) => event.type)).toEqual(["loan.requested", "loan.approved"]);
      expect(events.every((event) => event.state === "pending" && event.attempts === 0)).toBe(true);
    }
  });

  test("uses an explicit projection: no recipient, event ID or error details", async () => {
    const { asAda, loanId } = await setup();

    const [event] = await asAda.query(api.loans.listEvents, { loanId });

    expect(Object.keys(event!).sort()).toEqual(["attempts", "occurredAt", "state", "type"]);
  });

  test("IDOR: an unrelated user is FORBIDDEN", async () => {
    const { asCarol, loanId } = await setup();

    await expectCode(asCarol.query(api.loans.listEvents, { loanId }), "FORBIDDEN");
  });

  test("an admin can read the events of any loan", async () => {
    const { t, loanId } = await setup();
    const asAdmin = await makeAdmin(t, root);

    expect(await asAdmin.query(api.loans.listEvents, { loanId })).toHaveLength(1);
  });

  test("answers NOT_FOUND for a loan that does not exist", async () => {
    const { t, asBob, loanId } = await setup();
    await t.run(async (ctx) => await ctx.db.delete("loans", loanId));

    await expectCode(asBob.query(api.loans.listEvents, { loanId }), "NOT_FOUND");
  });
});
