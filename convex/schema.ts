import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { toolCategory, toolCondition, userRole } from "./lib/validators";

export default defineSchema({
  users: defineTable({
    tokenIdentifier: v.string(),
    displayName: v.string(),
    role: userRole,
    isTrustedLender: v.boolean(),
    trustedAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_tokenIdentifier", ["tokenIdentifier"]),

  tools: defineTable({
    ownerId: v.id("users"),
    name: v.string(),
    category: toolCategory,
    condition: toolCondition,
    description: v.string(),
    status: v.union(v.literal("active"), v.literal("archived")),
    archivedAt: v.optional(v.number()),
    archivedBy: v.optional(v.union(v.literal("owner"), v.literal("admin"))),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_owner", ["ownerId"])
    .index("by_status", ["status"])
    .index("by_status_category", ["status", "category"]),
});
