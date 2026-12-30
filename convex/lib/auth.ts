import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { appError } from "./errors";

// The identity comes from the Clerk JWT that Convex verified. It is never
// taken from function arguments.
export async function requireIdentity(ctx: QueryCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (identity === null) {
    throw appError("UNAUTHENTICATED");
  }
  return identity;
}

export async function getCurrentUser(ctx: QueryCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (identity === null) {
    return null;
  }
  return await ctx.db
    .query("users")
    .withIndex("by_tokenIdentifier", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
    .unique();
}

// First line of every private function. A valid token is not enough: the
// caller also needs a `users` row, which `users.ensureCurrentUser` creates
// after sign-in. Without the row there is no role to check.
export async function requireUser(ctx: QueryCtx): Promise<Doc<"users">> {
  const user = await getCurrentUser(ctx);
  if (user === null) {
    throw appError("UNAUTHENTICATED");
  }
  return user;
}

// Roles live in Convex, never in the token or in Clerk metadata.
export async function requireAdmin(ctx: QueryCtx): Promise<Doc<"users">> {
  const user = await requireUser(ctx);
  if (user.role !== "admin") {
    throw appError("FORBIDDEN");
  }
  return user;
}

// Ownership is checked against the stored `ownerId`, so guessing a tool ID
// gets an attacker nothing. Admins get no exception: editing someone's
// listing is not moderation (admins use `admin.*` functions for that).
export async function requireToolOwner(
  ctx: QueryCtx,
  toolId: Id<"tools">,
): Promise<{ user: Doc<"users">; tool: Doc<"tools"> }> {
  const user = await requireUser(ctx);
  const tool = await ctx.db.get("tools", toolId);
  if (tool === null) {
    throw appError("NOT_FOUND");
  }
  if (tool.ownerId !== user._id) {
    throw appError("FORBIDDEN");
  }
  return { user, tool };
}

// Only the lender stored on the loan may decide it. Admins get no exception,
// as with tools: moderation goes through `admin.*` functions.
export async function requireLender(
  ctx: QueryCtx,
  loanId: Id<"loans">,
): Promise<{ user: Doc<"users">; loan: Doc<"loans"> }> {
  const user = await requireUser(ctx);
  const loan = await ctx.db.get("loans", loanId);
  if (loan === null) {
    throw appError("NOT_FOUND");
  }
  if (loan.lenderId !== user._id) {
    throw appError("FORBIDDEN");
  }
  return { user, loan };
}
