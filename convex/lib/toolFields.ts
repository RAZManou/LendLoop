import { appError } from "./errors";
import { TOOL_DESCRIPTION_MAX, TOOL_NAME_MAX, TOOL_NAME_MIN } from "./validators";

// Pure, so the bounds are unit-testable. Trimming happens before the length
// check, so "  a " cannot sneak past the minimum.
export function parseToolText(input: { name: string; description: string }) {
  const name = input.name.trim();
  const description = input.description.trim();
  if (name.length < TOOL_NAME_MIN || name.length > TOOL_NAME_MAX) {
    throw appError("INVALID_INPUT");
  }
  if (description.length > TOOL_DESCRIPTION_MAX) {
    throw appError("INVALID_INPUT");
  }
  return { name, description };
}
