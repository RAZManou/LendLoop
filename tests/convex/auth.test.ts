import { describe, expect, test } from "vitest";
import { requireAdmin, requireToolOwner, requireUser } from "../../convex/lib/auth";
import { ada, bob, expectCode, makeAdmin, newConvex, root, signIn, validTool } from "./helpers";
import { api } from "../../convex/_generated/api";

// The helpers are tested directly because the admin functions that use
// `requireAdmin` arrive in M2.3.
describe("requireUser", () => {
  test("rejects no identity, and an identity without a users row", async () => {
    const t = newConvex();
    await expectCode(t.run((ctx) => requireUser(ctx)), "UNAUTHENTICATED");
    await expectCode(t.withIdentity(ada).run((ctx) => requireUser(ctx)), "UNAUTHENTICATED");
  });

  test("returns the caller's own row", async () => {
    const t = newConvex();
    const asAda = await signIn(t, ada);
    await signIn(t, bob);

    const user = await asAda.run((ctx) => requireUser(ctx));
    expect(user.displayName).toBe("Ada Lovelace");
  });
});

describe("requireAdmin", () => {
  test("rejects a plain user with FORBIDDEN and a stranger with UNAUTHENTICATED", async () => {
    const t = newConvex();
    const asAda = await signIn(t, ada);

    await expectCode(asAda.run((ctx) => requireAdmin(ctx)), "FORBIDDEN");
    await expectCode(t.run((ctx) => requireAdmin(ctx)), "UNAUTHENTICATED");
  });

  test("accepts an admin", async () => {
    const t = newConvex();
    const asRoot = await makeAdmin(t, root);

    const user = await asRoot.run((ctx) => requireAdmin(ctx));
    expect(user.role).toBe("admin");
  });
});

describe("requireToolOwner", () => {
  test("accepts the owner, rejects others (admin included)", async () => {
    const t = newConvex();
    const asAda = await signIn(t, ada);
    const asBob = await signIn(t, bob);
    const asRoot = await makeAdmin(t, root);
    const toolId = await asAda.mutation(api.tools.create, validTool);

    const { tool } = await asAda.run((ctx) => requireToolOwner(ctx, toolId));
    expect(tool._id).toBe(toolId);
    await expectCode(asBob.run((ctx) => requireToolOwner(ctx, toolId)), "FORBIDDEN");
    await expectCode(asRoot.run((ctx) => requireToolOwner(ctx, toolId)), "FORBIDDEN");
  });
});
