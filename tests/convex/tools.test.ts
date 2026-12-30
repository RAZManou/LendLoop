import { describe, expect, test } from "vitest";
import { api } from "../../convex/_generated/api";
import {
  ada,
  bob,
  expectCode,
  insertLoan,
  makeAdmin,
  newConvex,
  root,
  signIn,
  validTool,
} from "./helpers";

async function seedPublicTools(t: ReturnType<typeof newConvex>) {
  await t.run(async (ctx) => {
    const now = Date.now();
    const ownerId = await ctx.db.insert("users", {
      tokenIdentifier: "test|owner",
      displayName: "Owner",
      role: "user",
      isTrustedLender: false,
      createdAt: now,
      updatedAt: now,
    });
    const base = {
      ownerId,
      condition: "good" as const,
      description: "Private notes for signed-in users",
      createdAt: now,
      updatedAt: now,
    };
    await ctx.db.insert("tools", { ...base, name: "Cordless drill", category: "power_tools", status: "active" });
    await ctx.db.insert("tools", { ...base, name: "Camping stove", category: "camping", status: "active" });
    await ctx.db.insert("tools", {
      ...base,
      name: "Old ladder",
      category: "other",
      status: "archived",
      archivedAt: now,
      archivedBy: "owner",
    });
  });
}

describe("tools.listPublicAvailable", () => {
  test("works for a signed-out visitor and returns only name and category", async () => {
    const t = newConvex();
    await seedPublicTools(t);

    const tools = await t.query(api.tools.listPublicAvailable, {});

    expect(tools).toHaveLength(2);
    for (const tool of tools) {
      expect(Object.keys(tool).sort()).toEqual(["category", "name"]);
    }
    expect(tools.map((tool) => tool.name).sort()).toEqual(["Camping stove", "Cordless drill"]);
  });

  test("leaves out archived tools", async () => {
    const t = newConvex();
    await seedPublicTools(t);

    const tools = await t.query(api.tools.listPublicAvailable, {});
    expect(tools.map((tool) => tool.name)).not.toContain("Old ladder");
  });
});

describe("private tool functions reject callers without a user", () => {
  test("a signed-out caller is rejected by every private function", async () => {
    const t = newConvex();
    const asAda = await signIn(t, ada);
    const toolId = await asAda.mutation(api.tools.create, validTool);

    await expectCode(t.query(api.tools.listActive, {}), "UNAUTHENTICATED");
    await expectCode(t.query(api.tools.listMine, {}), "UNAUTHENTICATED");
    await expectCode(t.query(api.tools.get, { toolId }), "UNAUTHENTICATED");
    await expectCode(t.mutation(api.tools.create, validTool), "UNAUTHENTICATED");
    await expectCode(t.mutation(api.tools.update, { toolId, ...validTool }), "UNAUTHENTICATED");
    await expectCode(t.mutation(api.tools.archive, { toolId }), "UNAUTHENTICATED");
  });

  test("a valid token without a users row is rejected too", async () => {
    const t = newConvex();
    const asAda = await signIn(t, ada);
    const toolId = await asAda.mutation(api.tools.create, validTool);
    const ghost = t.withIdentity(bob); // never called ensureCurrentUser

    await expectCode(ghost.query(api.tools.listActive, {}), "UNAUTHENTICATED");
    await expectCode(ghost.mutation(api.tools.create, validTool), "UNAUTHENTICATED");
    await expectCode(ghost.mutation(api.tools.archive, { toolId }), "UNAUTHENTICATED");
  });
});

describe("tools.create", () => {
  test("makes the caller the owner and starts the tool as active", async () => {
    const t = newConvex();
    const asAda = await signIn(t, ada);

    const toolId = await asAda.mutation(api.tools.create, {
      ...validTool,
      name: "  Cordless drill  ",
    });

    const row = await t.run((ctx) => ctx.db.get("tools", toolId));
    const adaRow = await t.run((ctx) => ctx.db.query("users").unique());
    expect(row).toMatchObject({ ownerId: adaRow!._id, name: "Cordless drill", status: "active" });
  });

  test("rejects protected fields the client tries to send", async () => {
    const t = newConvex();
    const asAda = await signIn(t, ada);

    await expect(
      asAda.mutation(api.tools.create, { ...validTool, ownerId: "someone-else" } as never),
    ).rejects.toThrow();
    await expect(
      asAda.mutation(api.tools.create, { ...validTool, status: "archived" } as never),
    ).rejects.toThrow();
    expect(await t.run((ctx) => ctx.db.query("tools").collect())).toHaveLength(0);
  });

  test("enforces length bounds after trimming", async () => {
    const t = newConvex();
    const asAda = await signIn(t, ada);

    await expectCode(asAda.mutation(api.tools.create, { ...validTool, name: " a " }), "INVALID_INPUT");
    await expectCode(
      asAda.mutation(api.tools.create, { ...validTool, name: "x".repeat(81) }),
      "INVALID_INPUT",
    );
    await expectCode(
      asAda.mutation(api.tools.create, { ...validTool, description: "x".repeat(501) }),
      "INVALID_INPUT",
    );
    await asAda.mutation(api.tools.create, { ...validTool, name: "ab", description: "x".repeat(500) });
  });

  test("rejects a category outside the fixed list", async () => {
    const t = newConvex();
    const asAda = await signIn(t, ada);
    await expect(
      asAda.mutation(api.tools.create, { ...validTool, category: "weapons" } as never),
    ).rejects.toThrow();
  });
});

describe("tools.update", () => {
  test("lets the owner edit the listing", async () => {
    const t = newConvex();
    const asAda = await signIn(t, ada);
    const toolId = await asAda.mutation(api.tools.create, validTool);

    await asAda.mutation(api.tools.update, {
      toolId,
      name: "Hammer drill",
      category: "hand_tools",
      condition: "worn",
      description: "Heavy",
    });

    const row = await t.run((ctx) => ctx.db.get("tools", toolId));
    expect(row).toMatchObject({ name: "Hammer drill", category: "hand_tools", condition: "worn" });
  });

  test("IDOR: another user cannot edit it, and nothing changes", async () => {
    const t = newConvex();
    const asAda = await signIn(t, ada);
    const asBob = await signIn(t, bob);
    const toolId = await asAda.mutation(api.tools.create, validTool);

    await expectCode(asBob.mutation(api.tools.update, { toolId, ...validTool, name: "Hijacked" }), "FORBIDDEN");

    const row = await t.run((ctx) => ctx.db.get("tools", toolId));
    expect(row!.name).toBe("Cordless drill");
  });

  test("an admin who is not the owner cannot edit either", async () => {
    const t = newConvex();
    const asAda = await signIn(t, ada);
    const asRoot = await makeAdmin(t, root);
    const toolId = await asAda.mutation(api.tools.create, validTool);

    await expectCode(asRoot.mutation(api.tools.update, { toolId, ...validTool }), "FORBIDDEN");
  });

  test("cannot change owner or status through update", async () => {
    const t = newConvex();
    const asAda = await signIn(t, ada);
    const toolId = await asAda.mutation(api.tools.create, validTool);

    await expect(
      asAda.mutation(api.tools.update, { toolId, ...validTool, status: "archived" } as never),
    ).rejects.toThrow();
    await expect(
      asAda.mutation(api.tools.update, { toolId, ...validTool, ownerId: "x" } as never),
    ).rejects.toThrow();
  });

  test("cannot edit an archived tool", async () => {
    const t = newConvex();
    const asAda = await signIn(t, ada);
    const toolId = await asAda.mutation(api.tools.create, validTool);
    await asAda.mutation(api.tools.archive, { toolId });

    await expectCode(asAda.mutation(api.tools.update, { toolId, ...validTool }), "CONFLICT");
  });

  test("answers NOT_FOUND for a tool that was deleted", async () => {
    const t = newConvex();
    const asAda = await signIn(t, ada);
    const toolId = await asAda.mutation(api.tools.create, validTool);
    await t.run((ctx) => ctx.db.delete("tools", toolId));

    await expectCode(asAda.mutation(api.tools.update, { toolId, ...validTool }), "NOT_FOUND");
  });
});

describe("tools.archive", () => {
  test("lets the owner archive, and records who did it", async () => {
    const t = newConvex();
    const asAda = await signIn(t, ada);
    const toolId = await asAda.mutation(api.tools.create, validTool);

    await asAda.mutation(api.tools.archive, { toolId });

    const row = await t.run((ctx) => ctx.db.get("tools", toolId));
    expect(row).toMatchObject({ status: "archived", archivedBy: "owner" });
    expect(row!.archivedAt).toBeTypeOf("number");
  });

  test("IDOR: another user cannot archive it", async () => {
    const t = newConvex();
    const asAda = await signIn(t, ada);
    const asBob = await signIn(t, bob);
    const toolId = await asAda.mutation(api.tools.create, validTool);

    await expectCode(asBob.mutation(api.tools.archive, { toolId }), "FORBIDDEN");
    const row = await t.run((ctx) => ctx.db.get("tools", toolId));
    expect(row!.status).toBe("active");
  });

  test.each(["pending", "approved"] as const)("is refused while a %s loan exists", async (status) => {
    const t = newConvex();
    const asAda = await signIn(t, ada);
    const toolId = await asAda.mutation(api.tools.create, validTool);
    await insertLoan(t, toolId, status);

    await expectCode(asAda.mutation(api.tools.archive, { toolId }), "HAS_OPEN_LOANS");
    const row = await t.run((ctx) => ctx.db.get("tools", toolId));
    expect(row!.status).toBe("active");
  });

  test.each(["declined", "returned"] as const)("is allowed when the only loan is %s", async (status) => {
    const t = newConvex();
    const asAda = await signIn(t, ada);
    const toolId = await asAda.mutation(api.tools.create, validTool);
    await insertLoan(t, toolId, status);

    await asAda.mutation(api.tools.archive, { toolId });
    const row = await t.run((ctx) => ctx.db.get("tools", toolId));
    expect(row!.status).toBe("archived");
  });

  test("archiving twice is harmless and keeps the first timestamp", async () => {
    const t = newConvex();
    const asAda = await signIn(t, ada);
    const toolId = await asAda.mutation(api.tools.create, validTool);

    await asAda.mutation(api.tools.archive, { toolId });
    const first = await t.run((ctx) => ctx.db.get("tools", toolId));
    await asAda.mutation(api.tools.archive, { toolId });
    const second = await t.run((ctx) => ctx.db.get("tools", toolId));

    expect(second!.archivedAt).toBe(first!.archivedAt);
  });
});

describe("tools.listActive", () => {
  test("shows active tools with an explicit projection and no owner ID", async () => {
    const t = newConvex();
    const asAda = await signIn(t, ada);
    const asBob = await signIn(t, bob);
    await asAda.mutation(api.tools.create, validTool);

    const tools = await asBob.query(api.tools.listActive, {});

    expect(tools).toHaveLength(1);
    expect(Object.keys(tools[0]!).sort()).toEqual([
      "_id",
      "availability",
      "category",
      "condition",
      "description",
      "isOwner",
      "name",
      "ownerIsTrustedLender",
      "ownerName",
      "status",
    ]);
    expect(tools[0]).toMatchObject({ ownerName: "Ada Lovelace", isOwner: false });
  });

  test("filters by category and leaves out archived tools", async () => {
    const t = newConvex();
    const asAda = await signIn(t, ada);
    await asAda.mutation(api.tools.create, validTool);
    await asAda.mutation(api.tools.create, { ...validTool, name: "Tent", category: "camping" });
    const oldId = await asAda.mutation(api.tools.create, { ...validTool, name: "Old saw" });
    await asAda.mutation(api.tools.archive, { toolId: oldId });

    const all = await asAda.query(api.tools.listActive, {});
    const camping = await asAda.query(api.tools.listActive, { category: "camping" });

    expect(all.map((tool) => tool.name).sort()).toEqual(["Cordless drill", "Tent"]);
    expect(camping.map((tool) => tool.name)).toEqual(["Tent"]);
  });

  test("shows the trusted-lender flag of the owner", async () => {
    const t = newConvex();
    const asAda = await signIn(t, ada);
    await asAda.mutation(api.tools.create, validTool);
    await t.run(async (ctx) => {
      const user = await ctx.db.query("users").unique();
      await ctx.db.patch("users", user!._id, { isTrustedLender: true });
    });

    const [tool] = await asAda.query(api.tools.listActive, {});
    expect(tool).toMatchObject({ ownerIsTrustedLender: true, isOwner: true });
  });
});

describe("tools.listMine and tools.get", () => {
  test("listMine returns only the caller's tools, archived included", async () => {
    const t = newConvex();
    const asAda = await signIn(t, ada);
    const asBob = await signIn(t, bob);
    const adaTool = await asAda.mutation(api.tools.create, validTool);
    await asBob.mutation(api.tools.create, { ...validTool, name: "Bob's saw" });
    await asAda.mutation(api.tools.archive, { toolId: adaTool });

    const mine = await asAda.query(api.tools.listMine, {});
    expect(mine.map((tool) => [tool.name, tool.status])).toEqual([["Cordless drill", "archived"]]);
  });

  test("get hides an archived tool from everyone but its owner", async () => {
    const t = newConvex();
    const asAda = await signIn(t, ada);
    const asBob = await signIn(t, bob);
    const toolId = await asAda.mutation(api.tools.create, validTool);
    await asAda.mutation(api.tools.archive, { toolId });

    expect(await asAda.query(api.tools.get, { toolId })).toMatchObject({ status: "archived", isOwner: true });
    await expectCode(asBob.query(api.tools.get, { toolId }), "NOT_FOUND");
  });

  test("get returns an active tool to any signed-in user", async () => {
    const t = newConvex();
    const asAda = await signIn(t, ada);
    const asBob = await signIn(t, bob);
    const toolId = await asAda.mutation(api.tools.create, validTool);

    expect(await asBob.query(api.tools.get, { toolId })).toMatchObject({ name: "Cordless drill" });
  });
});
