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
  return { t, asAda, asBob, asCarol, toolId, loanId };
}

describe("signed-out callers", () => {
  test("every loan read rejects them", async () => {
    const { t, loanId } = await setup();

    await expectCode(t.query(api.loans.listMine, {}), "UNAUTHENTICATED");
    await expectCode(t.query(api.loans.listIncoming, {}), "UNAUTHENTICATED");
    await expectCode(t.query(api.loans.get, { loanId }), "UNAUTHENTICATED");
  });
});

describe("loans.listMine and loans.listIncoming", () => {
  test("the borrower sees the request as theirs, the lender sees it as incoming", async () => {
    const { asAda, asBob } = await setup();

    const mine = await asBob.query(api.loans.listMine, {});
    const incoming = await asAda.query(api.loans.listIncoming, {});

    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({
      toolName: validTool.name,
      borrowerName: bob.name,
      lenderName: ada.name,
      isBorrower: true,
      isLender: false,
      status: "pending",
      isOverdue: false,
    });
    expect(incoming).toHaveLength(1);
    expect(incoming[0]).toMatchObject({ isBorrower: false, isLender: true });
  });

  test("IDOR: unrelated users see nothing, and each side sees only its own list", async () => {
    const { asAda, asBob, asCarol } = await setup();

    expect(await asCarol.query(api.loans.listMine, {})).toEqual([]);
    expect(await asCarol.query(api.loans.listIncoming, {})).toEqual([]);
    expect(await asAda.query(api.loans.listMine, {})).toEqual([]);
    expect(await asBob.query(api.loans.listIncoming, {})).toEqual([]);
  });

  test("uses an explicit projection: no user IDs, tokens or raw fields", async () => {
    const { asBob } = await setup();

    const [loan] = await asBob.query(api.loans.listMine, {});

    expect(Object.keys(loan!).sort()).toEqual(
      ["_id", "borrowerName", "createdAt", "endDate", "isBorrower", "isLender", "isOverdue", "lenderName", "startDate", "status", "toolId", "toolName"].sort(),
    );
  });

  test("lists newest first and keeps open requests visible beside old history", async () => {
    const { asAda, asBob } = await setup();
    vi.setSystemTime(new Date("2027-01-10T13:00:00Z"));
    // A second tool: one borrower may have only one pending request per tool.
    const otherTool = await asAda.mutation(api.tools.create, validTool);
    const second = await asBob.mutation(api.loans.request, { toolId: otherTool, ...range });
    await asAda.mutation(api.loans.decline, { loanId: second });

    const mine = await asBob.query(api.loans.listMine, {});

    expect(mine.map((loan) => loan.status)).toEqual(["declined", "pending"]);
    expect(mine[0]).toMatchObject({ declineReason: "lender" });
    expect(mine[0]?.decidedAt).toBeDefined();
  });

  test("flags an approved loan past its end date as overdue", async () => {
    const { asAda, asBob, loanId } = await setup();
    await asAda.mutation(api.loans.approve, { loanId });
    vi.setSystemTime(new Date("2027-01-15T12:00:00Z"));

    const [loan] = await asBob.query(api.loans.listMine, {});

    expect(loan?.isOverdue).toBe(true);
  });
});

describe("loans.get", () => {
  test("both participants can read the loan", async () => {
    const { asAda, asBob, loanId } = await setup();

    expect(await asBob.query(api.loans.get, { loanId })).toMatchObject({ _id: loanId, isBorrower: true });
    expect(await asAda.query(api.loans.get, { loanId })).toMatchObject({ _id: loanId, isLender: true });
  });

  test("IDOR: an unrelated user is FORBIDDEN", async () => {
    const { asCarol, loanId } = await setup();

    await expectCode(asCarol.query(api.loans.get, { loanId }), "FORBIDDEN");
  });

  test("an admin can read any loan, without being a participant", async () => {
    const { t, loanId } = await setup();
    const asAdmin = await makeAdmin(t, root);

    expect(await asAdmin.query(api.loans.get, { loanId })).toMatchObject({ isBorrower: false, isLender: false });
  });

  test("answers NOT_FOUND for a loan that does not exist", async () => {
    const { t, asBob, loanId } = await setup();
    await t.run(async (ctx) => await ctx.db.delete("loans", loanId));

    await expectCode(asBob.query(api.loans.get, { loanId }), "NOT_FOUND");
  });
});
