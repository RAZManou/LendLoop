export const DISPLAY_NAME_MAX_LENGTH = 60;
export const DEFAULT_DISPLAY_NAME = "Neighbor";

type NameClaims = {
  name?: string;
  givenName?: string;
  preferredUsername?: string;
};

// Picks the first usable name claim. Anything that looks like an email is
// skipped, so we never store one by accident.
export function toDisplayName(claims: NameClaims): string {
  for (const candidate of [claims.name, claims.givenName, claims.preferredUsername]) {
    const cleaned = candidate?.trim().replace(/\s+/g, " ");
    if (cleaned && !cleaned.includes("@")) {
      // Array.from splits by code point, so an emoji is never cut in half.
      return Array.from(cleaned).slice(0, DISPLAY_NAME_MAX_LENGTH).join("").trimEnd();
    }
  }
  return DEFAULT_DISPLAY_NAME;
}
