// Manual test helper for the signed /automation/* endpoints (M4.1). It signs the
// way n8n will: logical path, fresh nonce, exact body bytes (docs/automation-contracts.md §1).
//
// Usage:
//   N8N_TO_LENDLOOP_SECRET=<same value as in Convex> \
//   CONVEX_SITE_URL=http://127.0.0.1:3211 \
//   node scripts/signed-call.mjs /automation/overdue/list '{"version":1,"cursor":null,"limit":10}' [--tamper | --replay | --stale]
//
// --tamper  changes one byte of the body after signing  -> expect 401
// --replay  sends the same signed request twice          -> 2nd answer 401
// --stale   signs a timestamp 301 s in the past          -> expect 401
import { createHash, createHmac, randomBytes } from "node:crypto";

const [path, payload, flag] = process.argv.slice(2);
const secret = process.env.N8N_TO_LENDLOOP_SECRET;
const base = process.env.CONVEX_SITE_URL;
if (!path || !payload || !secret || !base) {
  console.error("Usage: see the header of this file. N8N_TO_LENDLOOP_SECRET and CONVEX_SITE_URL are required.");
  process.exit(2);
}

const timestamp = String(Math.floor(Date.now() / 1000) - (flag === "--stale" ? 301 : 0));
const nonce = randomBytes(16).toString("hex");
const bodyHash = createHash("sha256").update(payload).digest("hex");
const canonical = ["v1", "POST", path, timestamp, nonce, bodyHash].join("\n");
const signature = "v1=" + createHmac("sha256", secret).update(canonical).digest("hex");

const send = async (body) => {
  const res = await fetch(base + path, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-lendloop-timestamp": timestamp,
      "x-lendloop-nonce": nonce,
      "x-lendloop-signature": signature,
    },
    body,
  });
  console.log(res.status, await res.text());
};

// Flipping the last byte keeps the length, so only the signature can catch it.
const sent = flag === "--tamper" ? payload.slice(0, -1) + (payload.endsWith("}") ? " " : "}") : payload;
await send(sent);
if (flag === "--replay") {
  await send(sent);
}
