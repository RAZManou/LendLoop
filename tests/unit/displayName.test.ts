import { describe, expect, test } from "vitest";
import {
  DEFAULT_DISPLAY_NAME,
  DISPLAY_NAME_MAX_LENGTH,
  toDisplayName,
} from "../../convex/lib/displayName";

describe("toDisplayName", () => {
  test("uses the full name first, trimmed and with collapsed spaces", () => {
    expect(toDisplayName({ name: "  Ada   Lovelace ", givenName: "Ada" })).toBe("Ada Lovelace");
  });

  test("falls back to the given name, then the username", () => {
    expect(toDisplayName({ givenName: "Ada", preferredUsername: "ada42" })).toBe("Ada");
    expect(toDisplayName({ preferredUsername: "ada42" })).toBe("ada42");
  });

  test("falls back to the default when no claim is usable", () => {
    expect(toDisplayName({})).toBe(DEFAULT_DISPLAY_NAME);
    expect(toDisplayName({ name: "   " })).toBe(DEFAULT_DISPLAY_NAME);
  });

  test("never returns something that looks like an email", () => {
    expect(toDisplayName({ name: "ada@example.test" })).toBe(DEFAULT_DISPLAY_NAME);
    expect(toDisplayName({ name: "ada@example.test", givenName: "Ada" })).toBe("Ada");
  });

  test("caps the length without cutting a character in half", () => {
    const long = "é".repeat(DISPLAY_NAME_MAX_LENGTH + 10);
    expect(Array.from(toDisplayName({ name: long }))).toHaveLength(DISPLAY_NAME_MAX_LENGTH);

    const emojis = "🔧".repeat(DISPLAY_NAME_MAX_LENGTH + 1);
    expect(toDisplayName({ name: emojis })).toBe("🔧".repeat(DISPLAY_NAME_MAX_LENGTH));
  });
});
