import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import {
  automationEventState,
  automationEventType,
  declineReason,
  loanStatus,
  notificationKind,
  toolCategory,
  toolCondition,
  toolStatus,
  userRole,
} from "./lib/validators";

// Full field lists and the reasons for each index: docs/architecture.md §3.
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
    status: toolStatus,
    archivedAt: v.optional(v.number()),
    archivedBy: v.optional(v.union(v.literal("owner"), v.literal("admin"))),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_owner", ["ownerId"])
    .index("by_status", ["status"])
    .index("by_status_category", ["status", "category"]),

  loans: defineTable({
    toolId: v.id("tools"),
    borrowerId: v.id("users"),
    // Copied from the tool's owner when the request is created, so a later
    // change to the tool cannot silently change who may approve it.
    lenderId: v.id("users"),
    // UTC date-only strings (YYYY-MM-DD). The end date is inclusive.
    startDate: v.string(),
    endDate: v.string(),
    status: loanStatus,
    declineReason: v.optional(declineReason),
    decidedAt: v.optional(v.number()),
    returnedAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_tool_status", ["toolId", "status", "startDate"])
    // Also serves "My requests" (borrowerId prefix) and the open-request limit.
    .index("by_borrower_status", ["borrowerId", "status"])
    .index("by_lender_status", ["lenderId", "status"])
    .index("by_status_endDate", ["status", "endDate"]),

  // Transactional outbox: written in the same transaction as the loan change.
  automationEvents: defineTable({
    // `<type>:<loanId>`: deterministic, so a retry reuses the same ID.
    eventId: v.string(),
    type: automationEventType,
    loanId: v.id("loans"),
    recipientId: v.id("users"),
    state: automationEventState,
    attempts: v.number(),
    nextAttemptAt: v.number(),
    leaseExpiresAt: v.optional(v.number()),
    lastAttemptAt: v.optional(v.number()),
    deliveredAt: v.optional(v.number()),
    lastError: v.optional(v.object({ code: v.string(), message: v.string() })),
    occurredAt: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_eventId", ["eventId"])
    .index("by_state_nextAttemptAt", ["state", "nextAttemptAt"])
    .index("by_loan", ["loanId"]),

  notifications: defineTable({
    idempotencyKey: v.string(),
    kind: notificationKind,
    loanId: v.id("loans"),
    recipientId: v.id("users"),
    message: v.string(),
    channel: v.literal("mock"),
    occurredAt: v.number(),
    createdAt: v.number(),
    readAt: v.optional(v.number()),
  })
    .index("by_idempotencyKey", ["idempotencyKey"])
    .index("by_recipient", ["recipientId", "createdAt"])
    .index("by_loan", ["loanId"]),

  reminders: defineTable({
    loanId: v.id("loans"),
    // `overdue:<loanId>:<YYYY-MM-DD>`: one reminder per loan per UTC day.
    reminderDate: v.string(),
    idempotencyKey: v.string(),
    state: v.literal("sent"),
    notificationId: v.id("notifications"),
    sentAt: v.number(),
  })
    .index("by_idempotencyKey", ["idempotencyKey"])
    .index("by_loan", ["loanId"]),

  // Replay protection for signed n8n → Convex calls.
  serviceNonces: defineTable({
    nonce: v.string(),
    expiresAt: v.number(),
  })
    .index("by_nonce", ["nonce"])
    .index("by_expiresAt", ["expiresAt"]),

  workflowFailures: defineTable({
    workflowName: v.string(),
    executionId: v.string(),
    lastNode: v.string(),
    message: v.string(),
    occurredAt: v.number(),
  }).index("by_occurredAt", ["occurredAt"]),
});
