import { v } from "convex/values";

export const toolCategory = v.union(
  v.literal("power_tools"),
  v.literal("hand_tools"),
  v.literal("garden"),
  v.literal("kitchen"),
  v.literal("camping"),
  v.literal("cleaning"),
  v.literal("other"),
);

export const toolCondition = v.union(
  v.literal("new"),
  v.literal("like_new"),
  v.literal("good"),
  v.literal("fair"),
  v.literal("worn"),
);

export const toolStatus = v.union(v.literal("active"), v.literal("archived"));

export const userRole = v.union(v.literal("user"), v.literal("admin"));

export const loanStatus = v.union(
  v.literal("pending"),
  v.literal("approved"),
  v.literal("declined"),
  v.literal("returned"),
);

export const toolAvailability = v.object({
  state: v.union(v.literal("available"), v.literal("on_loan"), v.literal("overdue")),
  until: v.optional(v.string()),
  nextBookingStart: v.optional(v.string()),
});

export const declineReason = v.union(v.literal("lender"), v.literal("listing_removed"));

export const automationEventType = v.union(
  v.literal("loan.requested"),
  v.literal("loan.approved"),
  v.literal("loan.declined"),
  v.literal("loan.returned"),
);

export const automationEventState = v.union(
  v.literal("pending"),
  v.literal("sending"),
  v.literal("delivered"),
  v.literal("failed"),
);

export const notificationKind = v.union(v.literal("request_event"), v.literal("overdue_reminder"));

// `v.string()` cannot express a length, so these bounds are enforced by
// `parseToolText` (convex/lib/toolFields.ts) before anything is written.
export const TOOL_NAME_MIN = 2;
export const TOOL_NAME_MAX = 80;
export const TOOL_DESCRIPTION_MAX = 500;
