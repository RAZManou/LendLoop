import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../../convex/_generated/api";
import { MAX_ATTEMPTS, REQUEST_EVENTS_PATH, SEND_TIMEOUT_MS } from "../../convex/lib/outboxRules";
import { verifySignature } from "../../convex/lib/signing";
import { ada, bob, expectCode, makeAdmin, newConvex, root, signIn, validTool } from "./helpers";

// Convex → n8n delivery (docs/automation-contracts.md §4). `fetch` is replaced
// by a fake n8n that checks the signature the way the real workflow does.
const SECRET = "test-secret-do-not-use-0000000000";
const URL = "http://127.0.0.1:5680/webhook/lendloop/request-events";
const NOW = new Date("2027-01-10T12:00:00Z");

// `newConvex` keeps the schema types, which `withIndex` needs.
type TestConvex = ReturnType<typeof newConvex>;

// All timers are fake, so the jobs scheduled by mutations only run when a
// test says so: nothing delivers in the background.
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  vi.stubEnv("LENDLOOP_TO_N8N_SECRET", SECRET);
  vi.stubEnv("N8N_REQUEST_EVENTS_WEBHOOK_URL", URL);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

type Call = { nonce: string; signatureOk: boolean; payload: Record<string, unknown>; url: string };
type Reply = number | "timeout" | "network" | "writeback";

let nonceCounter = 0;

// Plays n8n. "writeback" answers 200 after recording the notification, like
// Workflow A; a number answers with that status and writes nothing.
function fakeN8n(t: TestConvex, replies: Reply[]) {
  const calls: Call[] = [];
  const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
    const headers = init.headers as Record<string, string>;
    const body = init.body as Uint8Array<ArrayBuffer>;
    const verified = await verifySignature({
      secret: SECRET,
      method: init.method ?? "",
      path: REQUEST_EVENTS_PATH,
      timestamp: headers["x-lendloop-timestamp"] ?? null,
      nonce: headers["x-lendloop-nonce"] ?? null,
      signature: headers["x-lendloop-signature"] ?? null,
      body,
      nowSeconds: Math.floor(Date.now() / 1000),
    });
    const payload = JSON.parse(new TextDecoder().decode(body)) as Record<string, unknown>;
    calls.push({ nonce: headers["x-lendloop-nonce"]!, signatureOk: verified.ok, payload, url });
    const reply = replies[Math.min(calls.length - 1, replies.length - 1)]!;
    if (reply === "timeout") {
      // Hangs until the sender gives up, like a server that never answers.
      return await new Promise<Response>((_resolve, reject) => {
        init.signal?.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" })));
      });
    }
    if (reply === "network") {
      throw new TypeError("fetch failed");
    }
    if (reply === "writeback") {
      await t.mutation(internal.automation.recordNotification, {
        nonce: (++nonceCounter).toString(16).padStart(32, "0"),
        expiresAt: Date.now() + 600_000,
        eventId: payload.eventId as string,
        message: "ok",
      });
      return new Response('{"status":"delivered"}', { status: 200 });
    }
    return new Response(null, { status: reply });
  });
  vi.stubGlobal("fetch", fetchMock);
  return { calls, fetchMock };
}

async function setup() {
  const t = newConvex();
  const asAda = await signIn(t, ada);
  const asBob = await signIn(t, bob);
  const toolId = await asAda.mutation(api.tools.create, validTool);
  const loanId = await asBob.mutation(api.loans.request, { toolId, startDate: "2027-01-12", endDate: "2027-01-14" });
  return { t, asAda, asBob, toolId, loanId, eventId: `loan.requested:${loanId}` };
}

const eventRow = (t: TestConvex, eventId: string) =>
  t.run(async (ctx) => {
    const row = await ctx.db
      .query("automationEvents")
      .withIndex("by_eventId", (q) => q.eq("eventId", eventId))
      .unique();
    return row!;
  });

const deliver = (t: TestConvex, eventId: string) => t.action(internal.outbox.deliverEvent, { eventId });

const notificationCount = (t: TestConvex) => t.run(async (ctx) => (await ctx.db.query("notifications").collect()).length);

// Moves the clock to when the event is next due.
async function advanceToDue(t: TestConvex, eventId: string) {
  vi.setSystemTime((await eventRow(t, eventId)).nextAttemptAt);
}

describe("enqueue", () => {
  test("a loan change schedules the delivery job in the same transaction", async () => {
    const { t, eventId } = await setup();
    const jobs = await t.run(async (ctx) => await ctx.db.system.query("_scheduled_functions").collect());
    expect(jobs).toHaveLength(1);
    expect(jobs[0]!.args).toEqual([{ eventId }]);
  });

  test("the scheduler delivers the event end to end", async () => {
    const { t, eventId } = await setup();
    const n8n = fakeN8n(t, ["writeback"]);
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(n8n.calls).toHaveLength(1);
    expect((await eventRow(t, eventId)).state).toBe("delivered");
    expect(await notificationCount(t)).toBe(1);
  });

  test("a rejected loan change leaves no job behind", async () => {
    const { t, asAda, asBob } = await setup();
    const before = await t.run(async (ctx) => (await ctx.db.system.query("_scheduled_functions").collect()).length);
    // Declining a request that is not the lender's to decline fails, so nothing is enqueued.
    await expectCode(asBob.mutation(api.loans.decline, { loanId: (await t.run((ctx) => ctx.db.query("loans").first()))!._id }), "FORBIDDEN");
    void asAda;
    const after = await t.run(async (ctx) => (await ctx.db.system.query("_scheduled_functions").collect()).length);
    expect(after).toBe(before);
  });
});

describe("a successful delivery", () => {
  test("sends the signed contract body to the configured URL and ends delivered", async () => {
    const { t, asAda, loanId, eventId } = await setup();
    const n8n = fakeN8n(t, ["writeback"]);
    await deliver(t, eventId);

    expect(n8n.calls).toHaveLength(1);
    const [call] = n8n.calls;
    expect(call!.url).toBe(URL);
    expect(call!.signatureOk).toBe(true);
    expect(call!.payload).toMatchObject({
      version: 1,
      eventId,
      type: "loan.requested",
      loanRef: loanId,
      template: { toolName: "Cordless drill", startDate: "2027-01-12", endDate: "2027-01-14", reason: null },
    });
    const row = await eventRow(t, eventId);
    expect(row).toMatchObject({ state: "delivered", attempts: 1 });
    expect(row.leaseExpiresAt).toBeUndefined();
    // The recipient comes from the stored event, and the lender sees it.
    expect(await asAda.query(api.notifications.listMine, {})).toHaveLength(1);
  });

  test("the payload holds no name, email or description", async () => {
    const { t, eventId } = await setup();
    const n8n = fakeN8n(t, ["writeback"]);
    await deliver(t, eventId);
    const text = JSON.stringify(n8n.calls[0]!.payload);
    expect(text).not.toMatch(/Ada|Bob|example\.test|18V/);
  });

  test("a second run for a delivered event sends nothing", async () => {
    const { t, eventId } = await setup();
    const n8n = fakeN8n(t, ["writeback"]);
    await deliver(t, eventId);
    await deliver(t, eventId);
    expect(n8n.fetchMock).toHaveBeenCalledTimes(1);
  });

  test("two runs at the same time send once: only one can claim the event", async () => {
    const { t, eventId } = await setup();
    const n8n = fakeN8n(t, ["writeback"]);
    await Promise.all([deliver(t, eventId), deliver(t, eventId)]);
    expect(n8n.fetchMock).toHaveBeenCalledTimes(1);
    expect(await notificationCount(t)).toBe(1);
  });

  test("a replayed delivery creates no second notification", async () => {
    const { t, eventId } = await setup();
    fakeN8n(t, ["writeback", "writeback"]);
    await deliver(t, eventId);
    // Force the row back to pending, as if the acknowledgement had been lost.
    await t.run(async (ctx) => {
      const row = (await ctx.db.query("automationEvents").first())!;
      await ctx.db.patch("automationEvents", row._id, { state: "pending", nextAttemptAt: Date.now() });
    });
    await deliver(t, eventId);
    expect(await notificationCount(t)).toBe(1);
  });
});

describe("retry", () => {
  test("a 503 goes back to pending with a backoff and a scheduled retry", async () => {
    const { t, eventId } = await setup();
    fakeN8n(t, [503]);
    await deliver(t, eventId);
    const row = await eventRow(t, eventId);
    expect(row.state).toBe("pending");
    expect(row.attempts).toBe(1);
    expect(row.lastError).toEqual({ code: "http_503", message: "n8n answered with HTTP 503." });
    // First backoff is 30 s ± 20 %.
    expect(row.nextAttemptAt - Date.now()).toBeGreaterThanOrEqual(24_000);
    expect(row.nextAttemptAt - Date.now()).toBeLessThanOrEqual(36_000);
    const jobs = await t.run(async (ctx) => await ctx.db.system.query("_scheduled_functions").collect());
    expect(jobs.some((job) => job.scheduledTime === row.nextAttemptAt)).toBe(true);
  });

  test("the retry keeps the eventId and body, with a new nonce", async () => {
    const { t, eventId } = await setup();
    const n8n = fakeN8n(t, [503, "writeback"]);
    await deliver(t, eventId);
    await advanceToDue(t, eventId);
    await deliver(t, eventId);

    expect(n8n.calls).toHaveLength(2);
    expect(n8n.calls[1]!.payload).toEqual(n8n.calls[0]!.payload);
    expect(n8n.calls[1]!.nonce).not.toBe(n8n.calls[0]!.nonce);
    expect(n8n.calls[1]!.signatureOk).toBe(true);
    expect(await eventRow(t, eventId)).toMatchObject({ state: "delivered", attempts: 2 });
  });

  test("a run before the event is due does nothing", async () => {
    const { t, eventId } = await setup();
    const n8n = fakeN8n(t, [503]);
    await deliver(t, eventId);
    await deliver(t, eventId);
    expect(n8n.fetchMock).toHaveBeenCalledTimes(1);
  });

  test.each([
    [408, "http_408"],
    [429, "http_429"],
    ["network", "network"],
  ] as const)("%s is retried", async (reply, code) => {
    const { t, eventId } = await setup();
    fakeN8n(t, [reply]);
    await deliver(t, eventId);
    const row = await eventRow(t, eventId);
    expect(row.state).toBe("pending");
    expect(row.lastError?.code).toBe(code);
  });

  test("a server that never answers is cut off after the send timeout and retried", async () => {
    const { t, eventId } = await setup();
    // Cancel the enqueue job, so advancing the clock runs only this delivery.
    await t.run(async (ctx) => {
      for (const job of await ctx.db.system.query("_scheduled_functions").collect()) {
        await ctx.scheduler.cancel(job._id);
      }
    });
    const n8n = fakeN8n(t, ["timeout"]);
    const delivery = deliver(t, eventId);
    await vi.waitFor(() => expect(n8n.fetchMock).toHaveBeenCalled());
    vi.advanceTimersByTime(SEND_TIMEOUT_MS);
    await delivery;
    const row = await eventRow(t, eventId);
    expect(row.state).toBe("pending");
    expect(row.lastError?.code).toBe("timeout");
  });

  test("an answer of 200 without a write-back is retried as ack_missing", async () => {
    const { t, eventId } = await setup();
    fakeN8n(t, [200]);
    await deliver(t, eventId);
    const row = await eventRow(t, eventId);
    expect(row.state).toBe("pending");
    expect(row.lastError?.code).toBe("ack_missing");
  });

  test("the event fails after the last allowed attempt", async () => {
    const { t, eventId } = await setup();
    const n8n = fakeN8n(t, [503]);
    for (let i = 0; i < MAX_ATTEMPTS; i++) {
      await advanceToDue(t, eventId);
      await deliver(t, eventId);
    }
    expect(n8n.fetchMock).toHaveBeenCalledTimes(MAX_ATTEMPTS);
    expect(await eventRow(t, eventId)).toMatchObject({
      state: "failed",
      attempts: MAX_ATTEMPTS,
      lastError: { code: "http_503" },
    });
    // A failed event is not sent again on its own.
    await advanceToDue(t, eventId);
    await deliver(t, eventId);
    expect(n8n.fetchMock).toHaveBeenCalledTimes(MAX_ATTEMPTS);
  });

  test.each([400, 401, 404, 413])("a %i fails at once, with no retry", async (status) => {
    const { t, eventId } = await setup();
    fakeN8n(t, [status]);
    await deliver(t, eventId);
    expect(await eventRow(t, eventId)).toMatchObject({ state: "failed", attempts: 1, lastError: { code: `http_${status}` } });
  });

  test("the stored error never holds the response body", async () => {
    const { t, eventId } = await setup();
    vi.stubGlobal("fetch", vi.fn(async () => new Response("secret detail: ada@example.test", { status: 500 })));
    await deliver(t, eventId);
    expect(JSON.stringify((await eventRow(t, eventId)).lastError)).not.toMatch(/secret|ada/);
  });
});

describe("configuration", () => {
  test.each(["LENDLOOP_TO_N8N_SECRET", "N8N_REQUEST_EVENTS_WEBHOOK_URL"])("without %s nothing is claimed or sent", async (name) => {
    const { t, eventId } = await setup();
    const n8n = fakeN8n(t, ["writeback"]);
    vi.stubEnv(name, "");
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    await deliver(t, eventId);
    expect(n8n.fetchMock).not.toHaveBeenCalled();
    expect(await eventRow(t, eventId)).toMatchObject({ state: "pending", attempts: 0 });
  });

  test("a URL that is not http(s) is refused", async () => {
    const { t, eventId } = await setup();
    const n8n = fakeN8n(t, ["writeback"]);
    vi.stubEnv("N8N_REQUEST_EVENTS_WEBHOOK_URL", "file:///etc/passwd");
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    await deliver(t, eventId);
    expect(n8n.fetchMock).not.toHaveBeenCalled();
  });
});

describe("recovery cron", () => {
  test("an expired lease goes back to pending, with a retry scheduled", async () => {
    const { t, eventId } = await setup();
    // A claim whose action then crashed: sending, and nobody will report back.
    await t.mutation(internal.outbox.claimEvent, { eventId });
    expect(await eventRow(t, eventId)).toMatchObject({ state: "sending", attempts: 1 });

    vi.setSystemTime(Date.now() + 61_000);
    expect(await t.mutation(internal.outbox.recoverOutbox, {})).toMatchObject({ unlocked: 1 });
    const row = await eventRow(t, eventId);
    expect(row).toMatchObject({ state: "pending", lastError: { code: "lease_expired" } });
    expect(row.leaseExpiresAt).toBeUndefined();
  });

  test("a lease that has not expired is left alone", async () => {
    const { t, eventId } = await setup();
    await t.mutation(internal.outbox.claimEvent, { eventId });
    vi.setSystemTime(Date.now() + 30_000);
    expect(await t.mutation(internal.outbox.recoverOutbox, {})).toEqual({ unlocked: 0, scheduled: 0 });
    expect((await eventRow(t, eventId)).state).toBe("sending");
  });

  test("a due pending event whose job was lost is scheduled again and delivered", async () => {
    const { t, eventId } = await setup();
    // Lose the job created at enqueue time.
    await t.run(async (ctx) => {
      for (const job of await ctx.db.system.query("_scheduled_functions").collect()) {
        await ctx.scheduler.cancel(job._id);
      }
    });
    const n8n = fakeN8n(t, ["writeback"]);
    expect(await t.mutation(internal.outbox.recoverOutbox, {})).toEqual({ unlocked: 0, scheduled: 1 });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(n8n.fetchMock).toHaveBeenCalledTimes(1);
    expect((await eventRow(t, eventId)).state).toBe("delivered");
  });

  test("an event that is not due yet, and failed or delivered ones, are not scheduled", async () => {
    const { t, eventId } = await setup();
    fakeN8n(t, [503]);
    await deliver(t, eventId); // pending, due in about 30 s
    expect(await t.mutation(internal.outbox.recoverOutbox, {})).toEqual({ unlocked: 0, scheduled: 0 });
    await t.run(async (ctx) => {
      const row = (await ctx.db.query("automationEvents").first())!;
      await ctx.db.patch("automationEvents", row._id, { state: "failed" });
    });
    vi.setSystemTime(Date.now() + 3_600_000);
    expect(await t.mutation(internal.outbox.recoverOutbox, {})).toEqual({ unlocked: 0, scheduled: 0 });
  });

  test("a crashed final attempt fails the event instead of looping", async () => {
    const { t, eventId } = await setup();
    await t.run(async (ctx) => {
      const row = (await ctx.db.query("automationEvents").first())!;
      await ctx.db.patch("automationEvents", row._id, {
        state: "sending",
        attempts: MAX_ATTEMPTS,
        leaseExpiresAt: Date.now() - 1,
      });
    });
    await t.mutation(internal.outbox.recoverOutbox, {});
    expect(await eventRow(t, eventId)).toMatchObject({ state: "failed", lastError: { code: "lease_expired" } });
  });

  test("work per run is bounded", async () => {
    const { t } = await setup();
    await t.run(async (ctx) => {
      const row = (await ctx.db.query("automationEvents").first())!;
      for (let i = 0; i < 60; i++) {
        const { _id, _creationTime, ...rest } = row;
        void _id;
        void _creationTime;
        await ctx.db.insert("automationEvents", { ...rest, eventId: `bulk:${i}` });
      }
    });
    expect((await t.mutation(internal.outbox.recoverOutbox, {})).scheduled).toBe(50);
  });
});

describe("admin.replayEvent", () => {
  async function failedEvent() {
    const ctx = await setup();
    fakeN8n(ctx.t, [401]);
    await deliver(ctx.t, ctx.eventId);
    expect((await eventRow(ctx.t, ctx.eventId)).state).toBe("failed");
    return ctx;
  }

  test("an admin puts a failed event back in the queue with the same eventId", async () => {
    const { t, eventId } = await failedEvent();
    const asRoot = await makeAdmin(t, root);
    await asRoot.mutation(api.admin.replayEvent, { eventId });
    expect(await eventRow(t, eventId)).toMatchObject({ state: "pending", attempts: 0, eventId });
    expect((await eventRow(t, eventId)).lastError).toBeUndefined();

    const n8n = fakeN8n(t, ["writeback"]);
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(n8n.calls.at(-1)!.payload.eventId).toBe(eventId);
    expect((await eventRow(t, eventId)).state).toBe("delivered");
  });

  test("a regular user and an anonymous caller are refused", async () => {
    const { t, asAda, eventId } = await failedEvent();
    await expectCode(asAda.mutation(api.admin.replayEvent, { eventId }), "FORBIDDEN");
    await expectCode(t.mutation(api.admin.replayEvent, { eventId }), "UNAUTHENTICATED");
    expect((await eventRow(t, eventId)).state).toBe("failed");
  });

  test("only a failed event can be replayed, and it must exist", async () => {
    const { t, eventId } = await setup();
    const asRoot = await makeAdmin(t, root);
    await expectCode(asRoot.mutation(api.admin.replayEvent, { eventId }), "CONFLICT");
    await expectCode(asRoot.mutation(api.admin.replayEvent, { eventId: "loan.approved:nope" }), "NOT_FOUND");
  });

  test("an empty or oversized event ID is rejected before any lookup", async () => {
    const { t } = await setup();
    const asRoot = await makeAdmin(t, root);
    await expectCode(asRoot.mutation(api.admin.replayEvent, { eventId: "" }), "INVALID_INPUT");
    await expectCode(asRoot.mutation(api.admin.replayEvent, { eventId: "x".repeat(129) }), "INVALID_INPUT");
  });
});

describe("event types", () => {
  test("a listing removed by an admin is sent with its reason", async () => {
    const { t, toolId, loanId } = await setup();
    const asRoot = await makeAdmin(t, root);
    await asRoot.mutation(api.admin.removeListing, { toolId });
    const n8n = fakeN8n(t, ["writeback"]);
    await deliver(t, `loan.declined:${loanId}`);
    expect(n8n.calls[0]!.payload).toMatchObject({
      type: "loan.declined",
      template: { reason: "listing_removed" },
    });
  });
});
