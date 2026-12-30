import {
  TOOL_DESCRIPTION_MAX,
  TOOL_NAME_MAX,
  TOOL_NAME_MIN,
} from "../convex/lib/validators";

// Friendly wording for the tool form. Same bounds as `parseToolText` on the
// server, which re-checks them: this is UX only. Trimming comes first, as on
// the server.
export function describeToolProblem(name: string, description: string): string | null {
  const trimmedName = name.trim();
  if (trimmedName.length < TOOL_NAME_MIN || trimmedName.length > TOOL_NAME_MAX) {
    return `The name needs ${TOOL_NAME_MIN} to ${TOOL_NAME_MAX} characters.`;
  }
  if (description.trim().length > TOOL_DESCRIPTION_MAX) {
    return `The description can have at most ${TOOL_DESCRIPTION_MAX} characters.`;
  }
  return null;
}
