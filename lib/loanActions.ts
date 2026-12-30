import { errorCode, errorMessage } from "@/lib/errorMessage";

export type LenderAction = "approve" | "decline" | "return";

// The server's generic text for a conflict does not say what to do. Each
// action gets a sentence that does.
export function lenderActionError(action: LenderAction, error: unknown): string {
  const code = errorCode(error);
  if (code === "INVALID_TRANSITION") {
    return "This request was already handled. The list is up to date.";
  }
  if (code === "CONFLICT" && action === "approve") {
    return "This request can no longer be approved: its dates overlap another booking, the start date has passed, or the tool is overdue or removed. You can decline it.";
  }
  return errorMessage(error);
}
