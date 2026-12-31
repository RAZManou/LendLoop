import { describe, expect, test } from "vitest";
import { securityHeaders } from "../../lib/securityHeaders";

const header = (key: string) => securityHeaders.find((h) => h.key === key)?.value;

describe("securityHeaders", () => {
  test("blocks framing, in the modern and the legacy header", () => {
    expect(header("Content-Security-Policy")).toContain("frame-ancestors 'none'");
    expect(header("X-Frame-Options")).toBe("DENY");
  });

  test("turns off MIME sniffing and powerful browser features", () => {
    expect(header("X-Content-Type-Options")).toBe("nosniff");
    expect(header("Permissions-Policy")).toBe("camera=(), microphone=(), geolocation=()");
  });

  test("does not leak the full URL to other sites", () => {
    expect(header("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
  });

  test("sets no header twice", () => {
    const keys = securityHeaders.map((h) => h.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
