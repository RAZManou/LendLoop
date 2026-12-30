import { httpRouter } from "convex/server";
import { internal } from "./_generated/api";
import { env, httpAction, type ActionCtx } from "./_generated/server";
import {
  parseFailureBody,
  parseNotificationBody,
  parseOverdueListBody,
  parseReminderBody,
} from "./lib/automationBodies";
import { MAX_BODY_BYTES, NONCE_TTL_SECONDS, verifySignature } from "./lib/signing";

// Signed endpoints for n8n (docs/automation-contracts.md §3). They are
// authenticated by the HMAC protocol, not by Clerk. The checks run in the
// order of §1 "Verification order": size, signature, then JSON.

const http = httpRouter();

function json(status: number, body: unknown): Response {
  return Response.json(body, { status });
}

// One body for every authentication failure, so a caller learns nothing about
// which check failed.
const unauthorized = () => json(401, { error: "unauthorized" });
const tooLarge = () => json(413, { error: "payload_too_large" });
const invalid = () => json(400, { error: "invalid_request" });

// Reads at most MAX_BODY_BYTES + 1 bytes, so a request without a honest
// Content-Length cannot make us buffer an arbitrarily large body.
async function readCappedBody(request: Request): Promise<Uint8Array<ArrayBuffer> | null> {
  const declared = request.headers.get("content-length");
  if (declared !== null && Number(declared) > MAX_BODY_BYTES) {
    return null;
  }
  const reader = request.body?.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (reader !== undefined) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

type SignedCall = { nonce: string; expiresAt: number };

// `path` is the logical route that n8n signs, written once here and not read
// from the request URL, which a proxy or tunnel may rewrite.
function signedPost<T>(
  path: string,
  parse: (input: unknown) => T | null,
  run: (ctx: ActionCtx, call: SignedCall, body: T) => Promise<Response>,
) {
  return httpAction(async (ctx, request) => {
    const body = await readCappedBody(request);
    if (body === null) {
      return tooLarge();
    }
    const secret = env.N8N_TO_LENDLOOP_SECRET;
    if (secret === undefined || secret === "") {
      // Fail closed. The message holds no request data.
      console.error("N8N_TO_LENDLOOP_SECRET is not set");
      return unauthorized();
    }
    const verified = await verifySignature({
      secret,
      method: request.method,
      path,
      timestamp: request.headers.get("x-lendloop-timestamp"),
      nonce: request.headers.get("x-lendloop-nonce"),
      signature: request.headers.get("x-lendloop-signature"),
      body,
      nowSeconds: Math.floor(Date.now() / 1000),
    });
    if (!verified.ok) {
      return unauthorized();
    }
    let parsed: T | null = null;
    try {
      parsed = parse(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(body)));
    } catch {
      return invalid();
    }
    if (parsed === null) {
      return invalid();
    }
    const call = { nonce: verified.nonce, expiresAt: (verified.timestamp + NONCE_TTL_SECONDS) * 1000 };
    return await run(ctx, call, parsed);
  });
}

http.route({
  path: "/automation/notifications",
  method: "POST",
  handler: signedPost("/automation/notifications", parseNotificationBody, async (ctx, call, body) => {
    const result = await ctx.runMutation(internal.automation.recordNotification, { ...call, ...body });
    if (result.status === "replay") {
      return unauthorized();
    }
    if (result.status === "unknown_event") {
      return json(404, { error: "unknown_event" });
    }
    return json(200, result);
  }),
});

http.route({
  path: "/automation/overdue/list",
  method: "POST",
  handler: signedPost("/automation/overdue/list", parseOverdueListBody, async (ctx, call, body) => {
    // A read has no business write to share a mutation with, so the nonce
    // gets its own.
    if (!(await ctx.runMutation(internal.automation.useNonce, call))) {
      return unauthorized();
    }
    try {
      return json(200, await ctx.runQuery(internal.automation.listOverdue, body));
    } catch {
      // Convex rejects a cursor it did not issue.
      return invalid();
    }
  }),
});

http.route({
  path: "/automation/reminders",
  method: "POST",
  handler: signedPost("/automation/reminders", parseReminderBody, async (ctx, call, body) => {
    const result = await ctx.runMutation(internal.automation.recordReminder, { ...call, ...body });
    return result.status === "replay" ? unauthorized() : json(200, result);
  }),
});

http.route({
  path: "/automation/workflow-failures",
  method: "POST",
  handler: signedPost("/automation/workflow-failures", parseFailureBody, async (ctx, call, body) => {
    const result = await ctx.runMutation(internal.automation.recordWorkflowFailure, { ...call, ...body });
    return result.status === "replay" ? unauthorized() : json(200, result);
  }),
});

export default http;
