import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import { api } from "../../convex/_generated/api";
import schema from "../../convex/schema";
import { modules } from "../../convex/test.setup";

async function seedTools(t: ReturnType<typeof convexTest>) {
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
    const t = convexTest(schema, modules);
    await seedTools(t);

    const tools = await t.query(api.tools.listPublicAvailable, {});

    expect(tools).toHaveLength(2);
    for (const tool of tools) {
      expect(Object.keys(tool).sort()).toEqual(["category", "name"]);
    }
    expect(tools.map((tool) => tool.name).sort()).toEqual(["Camping stove", "Cordless drill"]);
  });

  test("leaves out archived tools", async () => {
    const t = convexTest(schema, modules);
    await seedTools(t);

    const tools = await t.query(api.tools.listPublicAvailable, {});
    expect(tools.map((tool) => tool.name)).not.toContain("Old ladder");
  });
});
