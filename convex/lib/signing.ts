// Signing protocol v1 (docs/automation-contracts.md §1). Pure functions over
// Web Crypto, so they run in the default Convex runtime and in unit tests.
// Nothing here reads the clock or an environment variable: the caller passes
// "now" and the secret.

export const SIGNATURE_VERSION = "v1";
export const MAX_SKEW_SECONDS = 300;
export const NONCE_TTL_SECONDS = 600;
export const MAX_BODY_BYTES = 16 * 1024;

const TIMESTAMP_PATTERN = /^\d{1,12}$/;
const NONCE_PATTERN = /^[0-9a-f]{32}$/;
const SIGNATURE_PATTERN = /^v1=([0-9a-f]{64})$/;

const encoder = new TextEncoder();

export function toHex(bytes: ArrayBuffer | Uint8Array): string {
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

function fromHex(hex: string): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

export async function sha256Hex(body: Uint8Array<ArrayBuffer>): Promise<string> {
  return toHex(await crypto.subtle.digest("SHA-256", body));
}

export type SignedParts = {
  method: string;
  // The logical route, not the URL the receiver sees: a proxy may rewrite that.
  path: string;
  timestamp: string;
  nonce: string;
  bodySha256: string;
};

export function canonicalString(parts: SignedParts): string {
  return [SIGNATURE_VERSION, parts.method.toUpperCase(), parts.path, parts.timestamp, parts.nonce, parts.bodySha256].join("\n");
}

function importKey(secret: string, usage: "sign" | "verify") {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [usage]);
}

// Used by the Convex → n8n sender (M4.2) and by tests.
export async function sign(secret: string, parts: SignedParts): Promise<string> {
  const mac = await crypto.subtle.sign("HMAC", await importKey(secret, "sign"), encoder.encode(canonicalString(parts)));
  return `${SIGNATURE_VERSION}=${toHex(mac)}`;
}

export type VerifyInput = {
  secret: string;
  method: string;
  path: string;
  // Header values as received, `null` when the header is missing.
  timestamp: string | null;
  nonce: string | null;
  signature: string | null;
  body: Uint8Array<ArrayBuffer>;
  nowSeconds: number;
};

// The reason is for tests and server-side reasoning only. The HTTP layer
// answers every failure with the same 401, so a caller learns nothing.
export type VerifyResult =
  | { ok: true; nonce: string; timestamp: number }
  | { ok: false; reason: "malformed" | "stale" | "bad_signature" };

export async function verifySignature(input: VerifyInput): Promise<VerifyResult> {
  const { timestamp, nonce, signature } = input;
  if (timestamp === null || nonce === null || signature === null) {
    return { ok: false, reason: "malformed" };
  }
  const match = SIGNATURE_PATTERN.exec(signature);
  if (!TIMESTAMP_PATTERN.test(timestamp) || !NONCE_PATTERN.test(nonce) || match === null) {
    return { ok: false, reason: "malformed" };
  }
  if (Math.abs(input.nowSeconds - Number(timestamp)) > MAX_SKEW_SECONDS) {
    return { ok: false, reason: "stale" };
  }
  const canonical = canonicalString({
    method: input.method,
    path: input.path,
    timestamp,
    nonce,
    bodySha256: await sha256Hex(input.body),
  });
  // `subtle.verify` compares in constant time, unlike `===` on two hex strings.
  const valid = await crypto.subtle.verify(
    "HMAC",
    await importKey(input.secret, "verify"),
    fromHex(match[1]!),
    encoder.encode(canonical),
  );
  return valid ? { ok: true, nonce, timestamp: Number(timestamp) } : { ok: false, reason: "bad_signature" };
}
