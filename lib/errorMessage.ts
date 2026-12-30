import { ConvexError } from "convex/values";

// Convex hides the message of a plain `Error` thrown on the server, but a
// ConvexError carries its data to the browser. Ours always has a fixed,
// sanitized `message` (see convex/lib/errors.ts), so it is safe to show.
export function errorMessage(error: unknown): string {
  if (error instanceof ConvexError) {
    const data: unknown = error.data;
    if (typeof data === "object" && data !== null && "message" in data && typeof data.message === "string") {
      return data.message;
    }
  }
  return "Something went wrong. Please try again.";
}

// The machine-readable code, for screens that word a specific error better
// than the generic server message.
export function errorCode(error: unknown): string | null {
  if (error instanceof ConvexError) {
    const data: unknown = error.data;
    if (typeof data === "object" && data !== null && "code" in data && typeof data.code === "string") {
      return data.code;
    }
  }
  return null;
}
