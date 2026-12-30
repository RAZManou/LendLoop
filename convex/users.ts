import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { internalMutation, mutation, query } from "./_generated/server";
import { getCurrentUser, requireIdentity } from "./lib/auth";
import { appError } from "./lib/errors";
import { toDisplayName } from "./lib/displayName";
import { userRole } from "./lib/validators";

const currentUserView = v.object({
  displayName: v.string(),
  role: userRole,
  isTrustedLender: v.boolean(),
});

function toCurrentUserView(user: Pick<Doc<"users">, "displayName" | "role" | "isTrustedLender">) {
  return {
    displayName: user.displayName,
    role: user.role,
    isTrustedLender: user.isTrustedLender,
  };
}

// Called by the browser after sign-in. Creates the caller's row on first
// sign-in and keeps the display name in sync with Clerk afterwards. Role and
// trust flags are never touched here.
export const ensureCurrentUser = mutation({
  args: {},
  returns: currentUserView,
  handler: async (ctx) => {
    const identity = await requireIdentity(ctx);
    const displayName = toDisplayName(identity);
    const now = Date.now();

    const existing = await getCurrentUser(ctx);
    if (existing === null) {
      const newUser = {
        tokenIdentifier: identity.tokenIdentifier,
        displayName,
        role: "user" as const,
        isTrustedLender: false,
        createdAt: now,
        updatedAt: now,
      };
      await ctx.db.insert("users", newUser);
      return toCurrentUserView(newUser);
    }

    if (existing.displayName !== displayName) {
      await ctx.db.patch("users", existing._id, { displayName, updatedAt: now });
      return toCurrentUserView({ ...existing, displayName });
    }
    return toCurrentUserView(existing);
  },
});

export const current = query({
  args: {},
  returns: v.union(v.null(), currentUserView),
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    return user === null ? null : toCurrentUserView(user);
  },
});

// The only way to create an admin. It is internal, so no browser can call it.
// The owner runs it from their terminal after signing in once:
//   npx convex run users:bootstrapAdmin '{"tokenIdentifier":"<value from users table>"}'
export const bootstrapAdmin = internalMutation({
  args: { tokenIdentifier: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await ctx.db
      .query("users")
      .withIndex("by_tokenIdentifier", (q) => q.eq("tokenIdentifier", args.tokenIdentifier))
      .unique();
    if (user === null) {
      throw appError("NOT_FOUND");
    }
    if (user.role !== "admin") {
      await ctx.db.patch("users", user._id, { role: "admin", updatedAt: Date.now() });
    }
    return null;
  },
});
