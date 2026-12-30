import { describe, expect, test } from "vitest";
import { canonicalString, sha256Hex, sign, verifySignature } from "../../convex/lib/signing";
import vectors from "./signing.vectors.json";

const encode = (text: string) => new TextEncoder().encode(text);

describe("signing v1 vectors", () => {
  test.each(vectors.cases)("$name", async (vector) => {
    const result = await verifySignature({
      secret: vectors.secret,
      method: vector.method,
      path: vector.path,
      timestamp: vector.timestamp,
      nonce: vector.nonce,
      signature: vector.signature,
      body: encode(vector.body),
      nowSeconds: vectors.now,
    });

    if (vector.expected === "ok") {
      expect(result.ok).toBe(true);
    } else {
      expect(result).toEqual({ ok: false, reason: vector.expected });
    }
  });
});

describe("signing v1", () => {
  const [valid] = vectors.cases;

  test("sign() reproduces the signature made independently with node:crypto", async () => {
    const signature = await sign(vectors.secret, {
      method: valid!.method,
      path: valid!.path,
      timestamp: valid!.timestamp,
      nonce: valid!.nonce,
      bodySha256: await sha256Hex(encode(valid!.body)),
    });

    expect(signature).toBe(valid!.signature);
  });

  test("the canonical string is six lines joined by \\n, with no trailing newline", () => {
    const text = canonicalString({ method: "post", path: "/x", timestamp: "1", nonce: "n", bodySha256: "h" });

    expect(text).toBe("v1\nPOST\n/x\n1\nn\nh");
  });

  test("a timestamp from the future beyond the window is stale too", async () => {
    const result = await verifySignature({
      secret: vectors.secret,
      method: valid!.method,
      path: valid!.path,
      timestamp: String(vectors.now + 301),
      nonce: valid!.nonce,
      signature: valid!.signature,
      body: encode(valid!.body),
      nowSeconds: vectors.now,
    });

    expect(result).toEqual({ ok: false, reason: "stale" });
  });

  test("a non-numeric timestamp is malformed", async () => {
    const result = await verifySignature({
      secret: vectors.secret,
      method: valid!.method,
      path: valid!.path,
      timestamp: "1e9",
      nonce: valid!.nonce,
      signature: valid!.signature,
      body: encode(valid!.body),
      nowSeconds: vectors.now,
    });

    expect(result).toEqual({ ok: false, reason: "malformed" });
  });
});
