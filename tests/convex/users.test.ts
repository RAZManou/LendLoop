import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import { api, internal } from "../../convex/_generated/api";
import schema from "../../convex/schema";
import { modules } from "../../convex/test.setup";
import { expectCode } from "./helpers";

const ada = { subject: "user_ada", name: "Ada Lovelace", email: "ada@example.test" };

describe("users.ensureCurrentUser", () => {
  test("rejects a signed-out caller", async () => {
    const t = convexTest(schema, modules);
    await expect(t.mutation(api.users.ensureCurrentUser, {})).rejects.toThrow(/signed in/);
  });

  test("creates a plain user on first sign-in, without storing the email", async () => {
    const t = convexTest(schema, modules);
    const asAda = t.withIdentity(ada);

    const me = await asAda.mutation(api.users.ensureCurrentUser, {});
    expect(me).toEqual({ displayName: "Ada Lovelace", role: "user", isTrustedLender: false });

    const rows = await t.run((ctx) => ctx.db.query("users").collect());
    expect(rows).toHaveLength(1);
    expect(JSON.stringify(rows)).not.toContain("ada@example.test");
  });

  test("is idempotent and keeps the display name in sync", async () => {
    const t = convexTest(schema, modules);
    await t.withIdentity(ada).mutation(api.users.ensureCurrentUser, {});
    await t.withIdentity(ada).mutation(api.users.ensureCurrentUser, {});
    const renamed = await t
      .withIdentity({ ...ada, name: "Ada King" })
      .mutation(api.users.ensureCurrentUser, {});

    expect(renamed.displayName).toBe("Ada King");
    const rows = await t.run((ctx) => ctx.db.query("users").collect());
    expect(rows).toHaveLength(1);
  });

  test("never changes the role or trust flag of an existing user", async () => {
    const t = convexTest(schema, modules);
    await t.withIdentity(ada).mutation(api.users.ensureCurrentUser, {});
    await t.run(async (ctx) => {
      const row = await ctx.db.query("users").unique();
      await ctx.db.patch("users", row!._id, { role: "admin", isTrustedLender: true });
    });

    const me = await t.withIdentity(ada).mutation(api.users.ensureCurrentUser, {});
    expect(me).toMatchObject({ role: "admin", isTrustedLender: true });
  });
});

describe("users.current", () => {
  test("returns null when signed out or before the row exists", async () => {
    const t = convexTest(schema, modules);
    expect(await t.query(api.users.current, {})).toBeNull();
    expect(await t.withIdentity(ada).query(api.users.current, {})).toBeNull();
  });

  test("returns only the caller's own view", async () => {
    const t = convexTest(schema, modules);
    await t.withIdentity(ada).mutation(api.users.ensureCurrentUser, {});
    await t.withIdentity({ subject: "user_bob", name: "Bob" }).mutation(api.users.ensureCurrentUser, {});

    expect(await t.withIdentity(ada).query(api.users.current, {})).toEqual({
      displayName: "Ada Lovelace",
      role: "user",
      isTrustedLender: false,
    });
  });
});

describe("role and trust are not reachable from the browser", () => {
  test("ensureCurrentUser rejects role and trust arguments", async () => {
    const t = convexTest(schema, modules);
    await expect(
      t.withIdentity(ada).mutation(api.users.ensureCurrentUser, { role: "admin" } as never),
    ).rejects.toThrow();
    await expect(
      t.withIdentity(ada).mutation(api.users.ensureCurrentUser, { isTrustedLender: true } as never),
    ).rejects.toThrow();
  });

  test("bootstrapAdmin is internal: it is not part of the public API", () => {
    expect("bootstrapAdmin" in api.users).toBe(false);
  });
});

describe("users.bootstrapAdmin", () => {
  test("promotes the matching user and nobody else", async () => {
    const t = convexTest(schema, modules);
    await t.withIdentity(ada).mutation(api.users.ensureCurrentUser, {});
    await t.withIdentity({ subject: "user_bob", name: "Bob" }).mutation(api.users.ensureCurrentUser, {});
    const adaToken = (await t.withIdentity(ada).run(async (ctx) => (await ctx.auth.getUserIdentity())!)).tokenIdentifier;

    await t.mutation(internal.users.bootstrapAdmin, { tokenIdentifier: adaToken });

    const roles = await t.run(async (ctx) =>
      (await ctx.db.query("users").collect()).map((u) => [u.displayName, u.role]),
    );
    expect(roles.sort()).toEqual([
      ["Ada Lovelace", "admin"],
      ["Bob", "user"],
    ]);
  });

  test("is idempotent and fails for an unknown user", async () => {
    const t = convexTest(schema, modules);
    await t.withIdentity(ada).mutation(api.users.ensureCurrentUser, {});
    const token = (await t.withIdentity(ada).run(async (ctx) => (await ctx.auth.getUserIdentity())!)).tokenIdentifier;

    await t.mutation(internal.users.bootstrapAdmin, { tokenIdentifier: token });
    await t.mutation(internal.users.bootstrapAdmin, { tokenIdentifier: token });
    await expectCode(t.mutation(internal.users.bootstrapAdmin, { tokenIdentifier: "nope" }), "NOT_FOUND");
  });
});
