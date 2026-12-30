import { ConvexError } from "convex/values";

// Fixed messages, so an error never echoes user input or internal details.
const MESSAGES = {
  UNAUTHENTICATED: "You must be signed in.",
} as const;

export type ErrorCode = keyof typeof MESSAGES;

export function appError(code: ErrorCode) {
  return new ConvexError({ code, message: MESSAGES[code] });
}
