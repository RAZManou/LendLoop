import { ConvexError } from "convex/values";

// Fixed messages, so an error never echoes user input or internal details.
const MESSAGES = {
  UNAUTHENTICATED: "You must be signed in.",
  FORBIDDEN: "You are not allowed to do this.",
  NOT_FOUND: "That item does not exist.",
  INVALID_INPUT: "Some of the values you sent are not valid.",
  CONFLICT: "This action conflicts with the current state of the item.",
  INVALID_TRANSITION: "This loan cannot move to that status.",
  LIMIT_REACHED: "You have too many open requests. Wait for answers first.",
  HAS_OPEN_LOANS: "This tool has pending or approved loans. Resolve them first.",
} as const;

export type ErrorCode = keyof typeof MESSAGES;

export function appError(code: ErrorCode) {
  return new ConvexError({ code, message: MESSAGES[code] });
}
