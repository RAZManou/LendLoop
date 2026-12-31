import { describe, expect, test } from "vitest";
import { api } from "../../convex/_generated/api";
import { addDays, todayUtc } from "../../convex/lib/loanRules";
import { modules } from "../../convex/test.setup";
import { ada, bob, expectCode, makeAdmin, newConvex, root, signIn, validTool } from "./helpers";

// The M5.2 review of every function a browser can call. The list is an
// allowlist on purpose: a new public function, or an internal one made public
// by mistake, fails the first test until someone reviews it and adds it here.
//   "open":   works signed out, and returns only public data
//   "user":   needs a signed-in user with a `users` row
//   "admin":  needs the admin role
const REVIEWED = {
  "admin:listLoans": "admin",
  "admin:listUsers": "admin",
  "admin:listFailedEvents": "admin",
  "admin:listWorkflowFailures": "admin",
  "admin:setTrustedLender": "admin",
  "admin:removeListing": "admin",
  "admin:replayEvent": "admin",
  "loans:request": "user",
  "loans:approve": "user",
  "loans:decline": "user",
  "loans:markReturned": "user",
  "loans:listMine": "user",
  "loans:listIncoming": "user",
  "loans:get": "user",
  "loans:listEvents": "user",
  "notifications:listMine": "user",
  "tools:listPublicAvailable": "open",
  "tools:listActive": "user",
  "tools:listMine": "user",
  "tools:get": "user",
  "tools:checkAvailability": "user",
  "tools:create": "user",
  "tools:update": "user",
  "tools:archive": "user",
  // Special cases, covered by their own tests: `ensureCurrentUser` needs a
  // token but no row, and `current` answers null when signed out.
  "users:ensureCurrentUser": "token",
  "users:current": "open",
} as const;

async function publicFunctions(): Promise<string[]> {
  const found: string[] = [];
  for (const [path, load] of Object.entries(modules)) {
    const exports = (await load()) as Record<string, unknown>;
    const file = path.replace(/^\.\//, "").replace(/\.[jt]s$/, "");
    for (const [name, value] of Object.entries(exports)) {
      if ((value as { isPublic?: boolean } | null)?.isPublic === true) {
        found.push(`${file}:${name}`);
      }
    }
  }
  return found.sort();
}

test("the browser can call exactly the functions that were reviewed", async () => {
  expect(await publicFunctions()).toEqual(Object.keys(REVIEWED).sort());
});

// One real tool and loan, so the arguments pass validation and the call
// reaches the authorization check instead of failing earlier.
// The booking window is relative to the real clock, so fixed dates would expire.
const day = (offset: number) => addDays(todayUtc(Date.now()), offset);

async function world() {
  const t = newConvex();
  const asAda = await signIn(t, ada);
  const asBob = await signIn(t, bob);
  const toolId = await asAda.mutation(api.tools.create, validTool);
  const loanId = await asBob.mutation(api.loans.request, { toolId, startDate: day(5), endDate: day(7) });
  const eventId = await t.run(async (ctx) => (await ctx.db.query("automationEvents").first())!.eventId);
  const userId = await t.run(async (ctx) => (await ctx.db.query("users").first())!._id);
  return { t, toolId, loanId, eventId, userId };
}

type World = Awaited<ReturnType<typeof world>>;

// Every user-level and admin function, called with valid arguments.
const calls: Record<string, (w: World) => [kind: "query" | "mutation", ref: unknown, args: object]> = {
  "admin:listLoans": () => ["query", api.admin.listLoans, {}],
  "admin:listUsers": () => ["query", api.admin.listUsers, {}],
  "admin:listFailedEvents": () => ["query", api.admin.listFailedEvents, {}],
  "admin:listWorkflowFailures": () => ["query", api.admin.listWorkflowFailures, {}],
  "admin:setTrustedLender": (w) => ["mutation", api.admin.setTrustedLender, { userId: w.userId, trusted: true }],
  "admin:removeListing": (w) => ["mutation", api.admin.removeListing, { toolId: w.toolId }],
  "admin:replayEvent": (w) => ["mutation", api.admin.replayEvent, { eventId: w.eventId }],
  "loans:request": (w) => ["mutation", api.loans.request, { toolId: w.toolId, startDate: day(20), endDate: day(21) }],
  "loans:approve": (w) => ["mutation", api.loans.approve, { loanId: w.loanId }],
  "loans:decline": (w) => ["mutation", api.loans.decline, { loanId: w.loanId }],
  "loans:markReturned": (w) => ["mutation", api.loans.markReturned, { loanId: w.loanId }],
  "loans:listMine": () => ["query", api.loans.listMine, {}],
  "loans:listIncoming": () => ["query", api.loans.listIncoming, {}],
  "loans:get": (w) => ["query", api.loans.get, { loanId: w.loanId }],
  "loans:listEvents": (w) => ["query", api.loans.listEvents, { loanId: w.loanId }],
  "notifications:listMine": () => ["query", api.notifications.listMine, {}],
  "tools:listActive": () => ["query", api.tools.listActive, {}],
  "tools:listMine": () => ["query", api.tools.listMine, {}],
  "tools:get": (w) => ["query", api.tools.get, { toolId: w.toolId }],
  "tools:checkAvailability": (w) => ["query", api.tools.checkAvailability, { toolId: w.toolId, startDate: day(40), endDate: day(41) }],
  "tools:create": () => ["mutation", api.tools.create, validTool],
  "tools:update": (w) => ["mutation", api.tools.update, { toolId: w.toolId, ...validTool }],
  "tools:archive": (w) => ["mutation", api.tools.archive, { toolId: w.toolId }],
};

// convex-test types each reference precisely; this sweep only needs "call it",
// and `withIdentity` returns a client type that differs from `newConvex`'s.
function run(client: unknown, [kind, ref, args]: [string, unknown, object]) {
  const caller = client as Record<string, (ref: unknown, args: object) => Promise<unknown>>;
  return caller[kind]!(ref, args);
}

describe("signed out", () => {
  test.each(Object.keys(calls))("%s answers UNAUTHENTICATED", async (name) => {
    const w = await world();
    await expectCode(run(w.t, calls[name]!(w)), "UNAUTHENTICATED");
  });

  test("a token without a users row is not enough for a private function", async () => {
    const w = await world();
    const stranger = w.t.withIdentity({ subject: "user_stranger", name: "Stranger" });
    for (const name of Object.keys(calls)) {
      await expectCode(run(stranger, calls[name]!(w)), "UNAUTHENTICATED");
    }
  });
});

describe("a signed-in user without the admin role", () => {
  test.each(Object.keys(calls).filter((name) => name.startsWith("admin:")))("%s answers FORBIDDEN", async (name) => {
    const w = await world();
    const asBob = w.t.withIdentity(bob);
    await expectCode(run(asBob, calls[name]!(w)), "FORBIDDEN");
  });

  test("the role cannot be reached through any user function", async () => {
    const w = await world();
    const asBob = w.t.withIdentity(bob);
    // `ensureCurrentUser` is the only function that writes a user row from a
    // browser call. Calling it again must not change the role.
    await asBob.mutation(api.users.ensureCurrentUser, {});
    expect(await asBob.query(api.users.current, {})).toMatchObject({ role: "user", isTrustedLender: false });
  });
});

describe("open functions", () => {
  test("users.current answers null and listPublicAvailable shows name and category only", async () => {
    const w = await world();
    expect(await w.t.query(api.users.current, {})).toBeNull();
    const tools = await w.t.query(api.tools.listPublicAvailable, {});
    expect(tools).toEqual([{ name: validTool.name, category: validTool.category }]);
  });

  test("ensureCurrentUser needs a token", async () => {
    const w = await world();
    await expectCode(w.t.mutation(api.users.ensureCurrentUser, {}), "UNAUTHENTICATED");
  });
});

describe("an admin", () => {
  test("is not exempt from ownership: the admin cannot decide someone else's loan", async () => {
    const w = await world();
    const asRoot = await makeAdmin(w.t, root);
    await expectCode(asRoot.mutation(api.loans.approve, { loanId: w.loanId }), "FORBIDDEN");
  });
});
