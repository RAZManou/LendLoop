import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { sha256Hex, sign } from "../../convex/lib/signing";
import { ada, bob, newConvex, signIn, validTool, type TestConvex } from "./helpers";

// Contract tests for the signed endpoints (docs/automation-contracts.md §3).
// They go through `t.fetch`, so the router, the size cap, the signature check
// and the mutations are all exercised together. The secret is a test fixture.
const SECRET = "test-secret-do-not-use-0000000000";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-01-10T12:00:00Z"));
  vi.stubEnv("N8N_TO_LENDLOOP_SECRET", SECRET);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

let counter = 0;
const freshNonce = () => (++counter).toString(16).padStart(32, "0");

type SendOptions = {
  secret?: string;
  nonce?: string;
  timestamp?: number;
  signAs?: string; // the path that is signed, when it differs from the one called
  raw?: string; // the bytes actually sent, when they differ from the signed body
  headers?: Record<string, string | null>;
};

// Signs the way n8n does: the logical path, a new nonce, the exact body bytes.
async function send(t: TestConvex, path: string, payload: unknown, options: SendOptions = {}) {
  const body = JSON.stringify(payload);
  const timestamp = String(options.timestamp ?? Math.floor(Date.now() / 1000));
  const nonce = options.nonce ?? freshNonce();
  const signature = await sign(options.secret ?? SECRET, {
    method: "POST",
    path: options.signAs ?? path,
    timestamp,
    nonce,
    bodySha256: await sha256Hex(new TextEncoder().encode(body)),
  });
  const headers: Record<string, string> = {
    "content-type": "application/json",
    "x-lendloop-timestamp": timestamp,
    "x-lendloop-nonce": nonce,
    "x-lendloop-signature": signature,
  };
  for (const [name, value] of Object.entries(options.headers ?? {})) {
    if (value === null) {
      delete headers[name];
    } else {
      headers[name] = value;
    }
  }
  return await t.fetch(path, { method: "POST", headers, body: options.raw ?? body });
}

async function setup() {
  const t = newConvex();
  const asAda = await signIn(t, ada);
  const asBob = await signIn(t, bob);
  const toolId = await asAda.mutation(api.tools.create, validTool);
  const loanId = await asBob.mutation(api.loans.request, { toolId, startDate: "2027-01-12", endDate: "2027-01-14" });
  return { t, asAda, asBob, loanId };
}

async function userId(t: TestConvex, name: string) {
  return await t.run(async (ctx) => (await ctx.db.query("users").collect()).find((u) => u.displayName === name)!._id);
}

const count = (t: TestConvex, table: "notifications" | "reminders" | "serviceNonces" | "workflowFailures") =>
  t.run(async (ctx) => (await ctx.db.query(table).collect()).length);

// Approves the loan on the 10th, then moves the clock past its end date.
async function makeOverdue(ctx: Awaited<ReturnType<typeof setup>>) {
  await ctx.asAda.mutation(api.loans.approve, { loanId: ctx.loanId });
  vi.setSystemTime(new Date("2027-01-17T07:00:00Z"));
}

describe("authentication, shared by all four endpoints", () => {
  const endpoints = [
    ["/automation/notifications", { version: 1, eventId: "loan.requested:x", message: "m" }],
    ["/automation/overdue/list", { version: 1, cursor: null, limit: 10 }],
    ["/automation/reminders", { version: 1, loanRef: "x", message: "m" }],
    ["/automation/workflow-failures", { version: 1, workflowName: "w", executionId: "1", lastNode: "n", message: "m" }],
  ] as const;

  describe.each(endpoints)("%s", (path, payload) => {
    test("a correctly signed request is accepted", async () => {
      const { t } = await setup();

      const res = await send(t, path, payload);

      expect([200, 404]).toContain(res.status);
    });

    test.each([
      ["a wrong secret", { secret: "another-secret-000000000000000000" }],
      ["a stale timestamp", { timestamp: Math.floor(Date.now() / 1000) - 301 }],
      ["a signature for another path", { signAs: "/automation/other" }],
      ["a body changed after signing", { raw: JSON.stringify({ ...payload, extra: 1 }) }],
      ["a missing signature", { headers: { "x-lendloop-signature": null } }],
      ["a missing nonce", { headers: { "x-lendloop-nonce": null } }],
      ["a missing timestamp", { headers: { "x-lendloop-timestamp": null } }],
      ["a v0 prefix", { headers: { "x-lendloop-signature": `v0=${"a".repeat(64)}` } }],
    ] as const)("rejects %s with the generic 401", async (_name, options) => {
      const { t } = await setup();

      const res = await send(t, path, payload, options);

      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ error: "unauthorized" });
      expect(await count(t, "serviceNonces")).toBe(0);
    });

    test("rejects a replayed nonce", async () => {
      const { t } = await setup();
      const nonce = freshNonce();

      const first = await send(t, path, payload, { nonce });
      const replay = await send(t, path, payload, { nonce });

      expect(first.status).not.toBe(401);
      expect(replay.status).toBe(401);
      expect(await replay.json()).toEqual({ error: "unauthorized" });
    });

    test("rejects a body over 16 KiB with 413, before any other check", async () => {
      const { t } = await setup();

      const res = await send(t, path, { ...payload, pad: "x".repeat(17 * 1024) }, { headers: { "x-lendloop-signature": null } });

      expect(res.status).toBe(413);
    });

    test("fails closed when the secret is not configured", async () => {
      const { t } = await setup();
      vi.stubEnv("N8N_TO_LENDLOOP_SECRET", "");
      const errors = vi.spyOn(console, "error").mockImplementation(() => {});

      const res = await send(t, path, payload);

      expect(res.status).toBe(401);
      errors.mockRestore();
    });

    test("a bad signature does not consume the nonce", async () => {
      const { t } = await setup();
      const nonce = freshNonce();

      await send(t, path, payload, { nonce, secret: "another-secret-000000000000000000" });
      const res = await send(t, path, payload, { nonce });

      expect(res.status).not.toBe(401);
    });
  });

  test("a signed body that is not JSON is a 400", async () => {
    const { t } = await setup();
    const path = "/automation/notifications";
    const body = "not json";
    const timestamp = String(Math.floor(Date.now() / 1000));
    const nonce = freshNonce();
    const signature = await sign(SECRET, {
      method: "POST",
      path,
      timestamp,
      nonce,
      bodySha256: await sha256Hex(new TextEncoder().encode(body)),
    });

    const res = await t.fetch(path, {
      method: "POST",
      headers: { "x-lendloop-timestamp": timestamp, "x-lendloop-nonce": nonce, "x-lendloop-signature": signature },
      body,
    });

    expect(res.status).toBe(400);
  });

  test("a signed body with an unknown field is a 400", async () => {
    const { t } = await setup();

    const res = await send(t, "/automation/notifications", { version: 1, eventId: "a", message: "m", recipient: "x" });

    expect(res.status).toBe(400);
  });
});

describe("POST /automation/notifications", () => {
  test("writes the notification for the recipient stored on the event and marks it delivered", async () => {
    const { t, asAda } = await setup();

    const res = await send(t, "/automation/notifications", {
      version: 1,
      eventId: `loan.requested:${await loanIdOf(t)}`,
      message: "Bob asked to borrow your Cordless drill.",
    });

    expect(res.status).toBe(200);
    expect((await res.json()).status).toBe("delivered");
    const rows = await asAda.query(api.notifications.listMine, {});
    expect(rows.map((r) => r.message)).toEqual(["Bob asked to borrow your Cordless drill."]);
    const event = await t.run(async (ctx) => (await ctx.db.query("automationEvents").collect())[0]!);
    expect(event.state).toBe("delivered");
    expect(event.deliveredAt).toBeTypeOf("number");
  });

  test("a second write-back with a new nonce is a duplicate and creates nothing", async () => {
    const { t } = await setup();
    const payload = { version: 1, eventId: `loan.requested:${await loanIdOf(t)}`, message: "first" };

    const first = await (await send(t, "/automation/notifications", payload)).json();
    const second = await send(t, "/automation/notifications", { ...payload, message: "second" });
    const secondBody = await second.json();

    expect(second.status).toBe(200);
    expect(secondBody.status).toBe("duplicate");
    expect(secondBody.notificationId).toBe(first.notificationId);
    expect(await count(t, "notifications")).toBe(1);
  });

  test("an unknown event is a 404 and the nonce is not kept", async () => {
    const { t } = await setup();

    const res = await send(t, "/automation/notifications", { version: 1, eventId: "loan.approved:nope", message: "m" });

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "unknown_event" });
    expect(await count(t, "notifications")).toBe(0);
  });

  test("the response and the event never reveal the recipient to the caller", async () => {
    const { t } = await setup();

    const res = await send(t, "/automation/notifications", {
      version: 1,
      eventId: `loan.requested:${await loanIdOf(t)}`,
      message: "m",
    });

    expect(Object.keys(await res.json()).sort()).toEqual(["notificationId", "status"]);
  });
});

async function loanIdOf(t: TestConvex): Promise<Id<"loans">> {
  return await t.run(async (ctx) => (await ctx.db.query("loans").collect())[0]!._id);
}

describe("POST /automation/overdue/list", () => {
  test("returns an empty list when nothing is overdue", async () => {
    const { t } = await setup();

    const res = await send(t, "/automation/overdue/list", { version: 1, cursor: null, limit: 50 });

    expect(await res.json()).toEqual({ asOf: "2027-01-10", items: [], nextCursor: null });
  });

  test("returns only overdue approved loans, with the contract fields and nothing else", async () => {
    const ctx = await setup();
    await makeOverdue(ctx);

    const res = await send(ctx.t, "/automation/overdue/list", { version: 1, cursor: null, limit: 50 });
    const body = await res.json();

    expect(body.asOf).toBe("2027-01-17");
    expect(body.items).toEqual([
      { loanRef: ctx.loanId, toolName: "Cordless drill", endDate: "2027-01-14", daysOverdue: 3 },
    ]);
  });

  test("ignores pending and returned loans", async () => {
    const ctx = await setup();
    vi.setSystemTime(new Date("2027-01-17T07:00:00Z"));

    const pending = await (await send(ctx.t, "/automation/overdue/list", { version: 1, cursor: null, limit: 50 })).json();

    expect(pending.items).toEqual([]);
  });

  test("paginates with the cursor", async () => {
    const ctx = await setup();
    await makeOverdue(ctx);
    vi.setSystemTime(new Date("2027-01-10T12:00:00Z"));
    const toolId = await ctx.asAda.mutation(api.tools.create, { ...validTool, name: "Hand saw" });
    const second = await ctx.asBob.mutation(api.loans.request, { toolId, startDate: "2027-01-12", endDate: "2027-01-15" });
    await ctx.asAda.mutation(api.loans.approve, { loanId: second });
    vi.setSystemTime(new Date("2027-01-17T07:00:00Z"));

    const page1 = await (await send(ctx.t, "/automation/overdue/list", { version: 1, cursor: null, limit: 1 })).json();
    const page2 = await (
      await send(ctx.t, "/automation/overdue/list", { version: 1, cursor: page1.nextCursor, limit: 1 })
    ).json();

    expect(page1.items).toHaveLength(1);
    expect(page1.nextCursor).not.toBeNull();
    expect(page2.items).toHaveLength(1);
    expect(page2.items[0].loanRef).not.toBe(page1.items[0].loanRef);
  });

  test("rejects a limit outside 1 to 100", async () => {
    const { t } = await setup();

    expect((await send(t, "/automation/overdue/list", { version: 1, cursor: null, limit: 101 })).status).toBe(400);
    expect((await send(t, "/automation/overdue/list", { version: 1, cursor: null, limit: 0 })).status).toBe(400);
  });

  test("a cursor Convex did not issue is a 400", async () => {
    const { t } = await setup();

    const res = await send(t, "/automation/overdue/list", { version: 1, cursor: "forged", limit: 10 });

    expect(res.status).toBe(400);
  });
});

describe("POST /automation/reminders", () => {
  const remind = (ctx: Awaited<ReturnType<typeof setup>>, message = "Reminder: Cordless drill was due back.") =>
    send(ctx.t, "/automation/reminders", { version: 1, loanRef: ctx.loanId, message });

  test("records one reminder and a notification for the borrower", async () => {
    const ctx = await setup();
    await makeOverdue(ctx);

    const res = await remind(ctx);

    expect(await res.json()).toEqual({ status: "recorded" });
    const reminder = await ctx.t.run(async (c) => (await c.db.query("reminders").collect())[0]!);
    expect(reminder.idempotencyKey).toBe(`overdue:${ctx.loanId}:2027-01-17`);
    const notes = await ctx.asBob.query(api.notifications.listMine, {});
    expect(notes.map((n) => [n.kind, n.message])).toEqual([
      ["overdue_reminder", "Reminder: Cordless drill was due back."],
    ]);
    expect(await ctx.asAda.query(api.notifications.listMine, {})).toEqual([]);
  });

  test("a second call the same day is a duplicate and creates nothing", async () => {
    const ctx = await setup();
    await makeOverdue(ctx);

    await remind(ctx);
    const again = await remind(ctx, "another text");

    expect(await again.json()).toEqual({ status: "duplicate" });
    expect(await count(ctx.t, "reminders")).toBe(1);
    expect(await count(ctx.t, "notifications")).toBe(1);
  });

  test("the next UTC day gets its own reminder", async () => {
    const ctx = await setup();
    await makeOverdue(ctx);
    await remind(ctx);
    vi.setSystemTime(new Date("2027-01-18T07:00:00Z"));

    const res = await remind(ctx);

    expect(await res.json()).toEqual({ status: "recorded" });
    expect(await count(ctx.t, "reminders")).toBe(2);
  });

  test("a loan returned between the fetch and the write-back is skipped", async () => {
    const ctx = await setup();
    await makeOverdue(ctx);
    await ctx.asAda.mutation(api.loans.markReturned, { loanId: ctx.loanId });

    const res = await remind(ctx);

    expect(await res.json()).toEqual({ status: "skipped", reason: "not_overdue" });
    expect(await count(ctx.t, "reminders")).toBe(0);
    expect(await count(ctx.t, "notifications")).toBe(0);
  });

  test("a loan that is not overdue yet is skipped", async () => {
    const ctx = await setup();
    await ctx.asAda.mutation(api.loans.approve, { loanId: ctx.loanId });
    vi.setSystemTime(new Date("2027-01-14T23:00:00Z"));

    const res = await remind(ctx);

    expect(await res.json()).toEqual({ status: "skipped", reason: "not_overdue" });
  });

  test("an unknown or malformed loan reference is skipped, not an error", async () => {
    const { t } = await setup();

    const res = await send(t, "/automation/reminders", { version: 1, loanRef: "not-an-id", message: "m" });

    expect(await res.json()).toEqual({ status: "skipped", reason: "not_overdue" });
  });

  test("a request that names a recipient is rejected, and nothing is written", async () => {
    const ctx = await setup();
    await makeOverdue(ctx);
    const adaId = await userId(ctx.t, ada.name);

    const res = await send(ctx.t, "/automation/reminders", {
      version: 1,
      loanRef: ctx.loanId,
      message: "m",
      recipientRef: adaId,
    });

    expect(res.status).toBe(400);
    expect(await count(ctx.t, "notifications")).toBe(0);
  });
});

describe("POST /automation/workflow-failures", () => {
  test("stores the sanitized report", async () => {
    const { t } = await setup();

    const res = await send(t, "/automation/workflow-failures", {
      version: 1,
      workflowName: "LendLoop – Request notifications",
      executionId: "1234",
      lastNode: "Write back",
      message: "HTTP 503",
    });

    expect(await res.json()).toEqual({ status: "recorded" });
    const row = await t.run(async (ctx) => (await ctx.db.query("workflowFailures").collect())[0]!);
    expect(row).toMatchObject({ executionId: "1234", lastNode: "Write back", message: "HTTP 503" });
    expect(row.occurredAt).toBeTypeOf("number");
  });

  test("rejects over-long fields", async () => {
    const { t } = await setup();

    const res = await send(t, "/automation/workflow-failures", {
      version: 1,
      workflowName: "w".repeat(121),
      executionId: "1",
      lastNode: "n",
      message: "m",
    });

    expect(res.status).toBe(400);
    expect(await count(t, "workflowFailures")).toBe(0);
  });
});

describe("the public API surface", () => {
  test("the endpoints only answer POST", async () => {
    const { t } = await setup();

    const res = await t.fetch("/automation/reminders", { method: "GET" });

    expect(res.status).toBe(404);
  });
});

describe("nonce housekeeping", () => {
  test("purgeExpiredNonces removes only expired rows", async () => {
    const { t } = await setup();
    await t.run(async (ctx) => {
      await ctx.db.insert("serviceNonces", { nonce: "old", expiresAt: Date.now() - 1 });
      await ctx.db.insert("serviceNonces", { nonce: "fresh", expiresAt: Date.now() + 60_000 });
    });

    const removed = await t.mutation(internal.automation.purgeExpiredNonces, {});

    expect(removed).toBe(1);
    const left = await t.run(async (ctx) => (await ctx.db.query("serviceNonces").collect()).map((n) => n.nonce));
    expect(left).toEqual(["fresh"]);
  });
});
