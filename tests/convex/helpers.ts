import { convexTest } from "convex-test";
import { ConvexError } from "convex/values";
import { expect } from "vitest";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import schema from "../../convex/schema";
import { modules } from "../../convex/test.setup";

export type TestConvex = ReturnType<typeof convexTest>;

export const ada = { subject: "user_ada", name: "Ada Lovelace", email: "ada@example.test" };
export const bob = { subject: "user_bob", name: "Bob Builder" };
export const root = { subject: "user_root", name: "Root Admin" };

export function newConvex() {
  return convexTest(schema, modules);
}

// Signs the person in the way the browser does (the users row is created by
// `users.ensureCurrentUser`) and returns a client acting as them.
export async function signIn(t: TestConvex, identity: { subject: string; name: string }) {
  const client = t.withIdentity(identity);
  await client.mutation(api.users.ensureCurrentUser, {});
  return client;
}

// Roles can only be granted from the CLI, so tests write them directly.
export async function makeAdmin(t: TestConvex, identity: { subject: string; name: string }) {
  const client = await signIn(t, identity);
  await t.run(async (ctx) => {
    const user = (await ctx.db.query("users").collect()).find((u) => u.displayName === identity.name);
    await ctx.db.patch("users", user!._id, { role: "admin" });
  });
  return client;
}

export const validTool = {
  name: "Cordless drill",
  category: "power_tools" as const,
  condition: "good" as const,
  description: "18V, two batteries",
};

// Asserts the typed error code, not just "something failed".
export async function expectCode(promise: Promise<unknown>, code: string) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ConvexError);
  expect((error as ConvexError<{ code: string }>).data.code).toBe(code);
}

export async function insertLoan(
  t: TestConvex,
  toolId: Id<"tools">,
  status: "pending" | "approved" | "declined" | "returned",
) {
  await t.run(async (ctx) => {
    const tool = await ctx.db.get("tools", toolId);
    const now = Date.now();
    const borrowerId = await ctx.db.insert("users", {
      tokenIdentifier: `test|borrower-${status}`,
      displayName: "Borrower",
      role: "user",
      isTrustedLender: false,
      createdAt: now,
      updatedAt: now,
    });
    await ctx.db.insert("loans", {
      toolId,
      borrowerId,
      lenderId: tool!.ownerId,
      startDate: "2027-01-10",
      endDate: "2027-01-12",
      status,
      createdAt: now,
      updatedAt: now,
    });
  });
}
