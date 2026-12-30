import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { requireToolOwner, requireUser } from "./lib/auth";
import { appError } from "./lib/errors";
import { approvedLoansForTool } from "./lib/loanData";
import { isValidDate, overlaps, toolAvailabilityToday, todayUtc } from "./lib/loanRules";
import { parseToolText } from "./lib/toolFields";
import { toolAvailability, toolCategory, toolCondition, toolStatus } from "./lib/validators";

const PUBLIC_LIST_LIMIT = 50;
// Availability is derived per tool, so we scan a bounded window of active
// tools and keep the first PUBLIC_LIST_LIMIT that are free today.
const PUBLIC_SCAN_LIMIT = 200;
const LIST_LIMIT = 100;

// The shape signed-in users see. It carries the owner's display name and
// trust flag for the badge, but never the owner's ID or token.
const toolView = v.object({
  _id: v.id("tools"),
  name: v.string(),
  category: toolCategory,
  condition: toolCondition,
  description: v.string(),
  status: toolStatus,
  ownerName: v.string(),
  ownerIsTrustedLender: v.boolean(),
  isOwner: v.boolean(),
  availability: toolAvailability,
});

// Queries cannot re-run when the day changes, so a live result may show
// yesterday's availability until the data changes or the page reloads. That is
// acceptable for display: every booking rule is re-checked in the mutations.
async function toToolView(ctx: QueryCtx, tool: Doc<"tools">, viewerId: Doc<"users">["_id"]) {
  const owner = await ctx.db.get("users", tool.ownerId);
  const approved = await approvedLoansForTool(ctx, tool._id);
  return {
    _id: tool._id,
    name: tool.name,
    category: tool.category,
    condition: tool.condition,
    description: tool.description,
    status: tool.status,
    ownerName: owner?.displayName ?? "Neighbor",
    ownerIsTrustedLender: owner?.isTrustedLender ?? false,
    isOwner: tool.ownerId === viewerId,
    availability: toolAvailabilityToday(approved, todayUtc(Date.now())),
  };
}

// The only tool query open to signed-out visitors. It returns name and
// category and nothing else: no ID, owner, description or dates. Hiding a
// field in the UI would not protect it, so we never send it.
export const listPublicAvailable = query({
  args: {},
  returns: v.array(v.object({ name: v.string(), category: toolCategory })),
  handler: async (ctx) => {
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_status", (q) => q.eq("status", "active"))
      .order("desc")
      .take(PUBLIC_SCAN_LIMIT);
    const today = todayUtc(Date.now());
    const available: { name: string; category: Doc<"tools">["category"] }[] = [];
    for (const tool of tools) {
      if (available.length >= PUBLIC_LIST_LIMIT) {
        break;
      }
      const approved = await approvedLoansForTool(ctx, tool._id);
      if (toolAvailabilityToday(approved, today).state === "available") {
        available.push({ name: tool.name, category: tool.category });
      }
    }
    return available;
  },
});

// All tools, for signed-in users. Archived tools never appear here.
export const listActive = query({
  args: { category: v.optional(toolCategory) },
  returns: v.array(toolView),
  handler: async (ctx, args) => {
    const viewer = await requireUser(ctx);
    const category = args.category;
    const tools =
      category === undefined
        ? await ctx.db
            .query("tools")
            .withIndex("by_status", (q) => q.eq("status", "active"))
            .order("desc")
            .take(LIST_LIMIT)
        : await ctx.db
            .query("tools")
            .withIndex("by_status_category", (q) => q.eq("status", "active").eq("category", category))
            .order("desc")
            .take(LIST_LIMIT);
    return await Promise.all(tools.map((tool) => toToolView(ctx, tool, viewer._id)));
  },
});

// "My listings": the caller's own tools, archived ones included so the
// owner can still see their history.
export const listMine = query({
  args: {},
  returns: v.array(toolView),
  handler: async (ctx) => {
    const viewer = await requireUser(ctx);
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) => q.eq("ownerId", viewer._id))
      .order("desc")
      .take(LIST_LIMIT);
    return await Promise.all(tools.map((tool) => toToolView(ctx, tool, viewer._id)));
  },
});

// An archived tool is visible to its owner only. For everyone else it
// answers NOT_FOUND, the same as a tool that never existed.
export const get = query({
  args: { toolId: v.id("tools") },
  returns: toolView,
  handler: async (ctx, args) => {
    const viewer = await requireUser(ctx);
    const tool = await ctx.db.get("tools", args.toolId);
    if (tool === null || (tool.status === "archived" && tool.ownerId !== viewer._id)) {
      throw appError("NOT_FOUND");
    }
    return await toToolView(ctx, tool, viewer._id);
  },
});

// For the request form: is this date range free, and which ranges are taken?
// Ranges carry no borrower identity. An archived tool is NOT_FOUND to
// everyone but its owner, as in `get`.
export const checkAvailability = query({
  args: { toolId: v.id("tools"), startDate: v.string(), endDate: v.string() },
  returns: v.object({
    available: v.boolean(),
    blockedRanges: v.array(v.object({ startDate: v.string(), endDate: v.string() })),
  }),
  handler: async (ctx, args) => {
    const viewer = await requireUser(ctx);
    const tool = await ctx.db.get("tools", args.toolId);
    if (tool === null || (tool.status === "archived" && tool.ownerId !== viewer._id)) {
      throw appError("NOT_FOUND");
    }
    // Only the shape is checked here. The booking window rules belong to
    // `loans.request`, and a past range is simply reported as free or taken.
    if (!isValidDate(args.startDate) || !isValidDate(args.endDate) || args.endDate < args.startDate) {
      throw appError("INVALID_INPUT");
    }
    const approved = await approvedLoansForTool(ctx, tool._id);
    return {
      available: !approved.some((loan) => overlaps(loan, args)),
      blockedRanges: approved.map((loan) => ({ startDate: loan.startDate, endDate: loan.endDate })),
    };
  },
});

// The owner is always the caller. `ownerId`, `status` and the timestamps are
// not arguments, so a client cannot set them.
export const create = mutation({
  args: {
    name: v.string(),
    category: toolCategory,
    condition: toolCondition,
    description: v.string(),
  },
  returns: v.id("tools"),
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const { name, description } = parseToolText(args);
    const now = Date.now();
    return await ctx.db.insert("tools", {
      ownerId: user._id,
      name,
      category: args.category,
      condition: args.condition,
      description,
      status: "active",
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const update = mutation({
  args: {
    toolId: v.id("tools"),
    name: v.string(),
    category: toolCategory,
    condition: toolCondition,
    description: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { tool } = await requireToolOwner(ctx, args.toolId);
    if (tool.status === "archived") {
      throw appError("CONFLICT");
    }
    const { name, description } = parseToolText(args);
    // Patch lists its fields explicitly: nothing else can be written.
    await ctx.db.patch("tools", tool._id, {
      name,
      category: args.category,
      condition: args.condition,
      description,
      updatedAt: Date.now(),
    });
    return null;
  },
});

// Archiving is a soft delete, so loan history always points at a real tool.
// The owner may archive only when no request is waiting or in progress.
// (Admin removal, which auto-declines pending requests, is `admin.removeListing`.)
export const archive = mutation({
  args: { toolId: v.id("tools") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { tool } = await requireToolOwner(ctx, args.toolId);
    if (tool.status === "archived") {
      return null;
    }
    for (const status of ["pending", "approved"] as const) {
      const openLoan = await ctx.db
        .query("loans")
        .withIndex("by_tool_status", (q) => q.eq("toolId", tool._id).eq("status", status))
        .first();
      if (openLoan !== null) {
        throw appError("HAS_OPEN_LOANS");
      }
    }
    const now = Date.now();
    await ctx.db.patch("tools", tool._id, {
      status: "archived",
      archivedAt: now,
      archivedBy: "owner",
      updatedAt: now,
    });
    return null;
  },
});
