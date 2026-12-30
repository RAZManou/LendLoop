// @vitest-environment node
import { createHash, createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { sha256Hex, verifySignature } from "../../convex/lib/signing";
import { buildEventPayload } from "../../convex/lib/outboxRules";
import vectors from "./signing.vectors.json";

// The Code nodes of Workflow A (n8n/workflows/) run in n8n's task runner, so
// they cannot be imported. These tests read the exported JSON and run each
// snippet in a function that stands in for the runner, so what is tested is
// the file that gets imported. The two Crypto nodes are replaced by node:crypto.

type WorkflowNode = { name: string; parameters: { jsCode?: string } };
const [workflow] = JSON.parse(
  readFileSync("n8n/workflows/workflow-a-request-notifications.json", "utf8"),
) as { nodes: WorkflowNode[] }[];

function snippet(name: string): string {
  const code = workflow!.nodes.find((node) => node.name === name)?.parameters.jsCode;
  if (code === undefined) throw new Error(`no Code node named ${name}`);
  return code;
}

type Item = { json: Record<string, unknown>; binary?: { data: { data: string } } };
type Scope = { webhook?: Item; input?: Record<string, unknown>; prepared?: Record<string, unknown> };

// Runs a snippet the way the runner does: `$`, `$input` and `require` in scope,
// and a top-level `return`.
function run(code: string, scope: Scope): Record<string, unknown> {
  const $ = (name: string) => {
    const item = name === "Webhook" ? scope.webhook : { json: scope.prepared ?? {} };
    return { first: () => item, last: () => item };
  };
  const $input = { first: () => ({ json: scope.input ?? {} }) };
  const fn = new Function("$", "$input", "require", code);
  return (fn($, $input, require) as Item[])[0]!.json;
}

const WEBHOOK_PATH = "/webhook/lendloop/request-events";
const SECRET = vectors.secret;
const hex = (value: string | Buffer) => createHash("sha256").update(value).digest("hex");

function webhookItem(body: string, headers: Record<string, string | undefined>): Item {
  return { json: { headers }, binary: { data: { data: Buffer.from(body, "utf8").toString("base64") } } };
}

// What the workflow does before and after the HMAC Crypto node.
function authorize(
  webhook: Item,
  options: { secret?: string; path?: string; verifyCode?: string; canonicalCode?: string } = {},
) {
  const body = Buffer.from(webhook.binary!.data.data, "base64");
  const { canonical } = run(options.canonicalCode ?? snippet("Build canonical"), {
    webhook,
    input: { bodySha256: hex(body) },
  }) as { canonical: string };
  const computedHmac = createHmac("sha256", options.secret ?? SECRET).update(canonical).digest("hex");
  return run(options.verifyCode ?? snippet("Verify signature"), { webhook, input: { computedHmac } });
}

function signedWebhook(body: string, overrides: Record<string, string | undefined> = {}, now = Date.now()) {
  const timestamp = String(Math.floor(now / 1000));
  const nonce = "0123456789abcdef0123456789abcdef";
  const canonical = ["v1", "POST", WEBHOOK_PATH, timestamp, nonce, hex(body)].join("\n");
  const signature = "v1=" + createHmac("sha256", SECRET).update(canonical).digest("hex");
  return webhookItem(body, {
    "x-lendloop-timestamp": timestamp,
    "x-lendloop-nonce": nonce,
    "x-lendloop-signature": signature,
    ...overrides,
  });
}

describe("Verify signature", () => {
  const body = '{"version":1}';

  test("accepts a correctly signed, fresh request", () => {
    expect(authorize(signedWebhook(body))).toEqual({ authorized: true, rejection: null });
  });

  test("rejects a body changed after signing", () => {
    const original = signedWebhook(body);
    const tampered = { ...original, binary: signedWebhook('{"version":2}').binary };
    expect(authorize(tampered)).toEqual({ authorized: false, rejection: 401 });
  });

  test("rejects a signature made with another secret", () => {
    expect(authorize(signedWebhook(body), { secret: "another-secret-0000000000000000" })).toMatchObject({ authorized: false });
  });

  test("rejects a stale timestamp and accepts the edge of the window", () => {
    const now = Date.now();
    expect(authorize(signedWebhook(body, {}, now - 301_000))).toMatchObject({ authorized: false, rejection: 401 });
    expect(authorize(signedWebhook(body, {}, now - 299_000))).toMatchObject({ authorized: true });
  });

  test.each([
    ["missing timestamp", { "x-lendloop-timestamp": undefined }],
    ["missing nonce", { "x-lendloop-nonce": undefined }],
    ["missing signature", { "x-lendloop-signature": undefined }],
    ["short nonce", { "x-lendloop-nonce": "abc" }],
    ["v0 prefix", { "x-lendloop-signature": "v0=" + "a".repeat(64) }],
    ["empty signature", { "x-lendloop-signature": "" }],
  ])("rejects %s", (_name, overrides) => {
    expect(authorize(signedWebhook(body, overrides))).toEqual({ authorized: false, rejection: 401 });
  });

  test("rejects an uppercase-hex signature", () => {
    const webhook = signedWebhook(body);
    const headers = webhook.json.headers as Record<string, string>;
    headers["x-lendloop-signature"] = headers["x-lendloop-signature"]!.toUpperCase().replace("V1=", "v1=");
    expect(authorize(webhook)).toEqual({ authorized: false, rejection: 401 });
  });

  test("answers 413 for a body over 16 KiB, before looking at the signature", () => {
    const big = JSON.stringify({ pad: "x".repeat(16 * 1024) });
    expect(authorize(signedWebhook(big))).toEqual({ authorized: false, rejection: 413 });
  });

  // The shared vectors (docs/automation-contracts.md §1). They were signed for
  // other paths, so each one runs against a copy of the snippet whose path
  // constant is the vector's own. The method case is skipped: this webhook only
  // accepts POST, so the snippet has no method to compare.
  describe("shared signing vectors", () => {
    test.each(vectors.cases.filter((vector) => vector.method === "POST"))("$name", (vector) => {
      const withPath = (code: string) => code.replace(WEBHOOK_PATH, vector.path);
      const headers = {
        "x-lendloop-timestamp": vector.timestamp,
        "x-lendloop-nonce": vector.nonce,
        "x-lendloop-signature": vector.signature ?? undefined,
      };
      // The snippet reads the clock, and the vectors are pinned to a fixed "now".
      const real = Date.now;
      Date.now = () => vectors.now * 1000;
      try {
        const result = authorize(webhookItem(vector.body, headers), {
          secret: vectors.secret,
          canonicalCode: withPath(snippet("Build canonical")),
        });
        expect(result.authorized).toBe(vector.expected === "ok");
      } finally {
        Date.now = real;
      }
    });
  });
});

describe("Parse event", () => {
  const payload = (type: string, extra: Record<string, unknown> = {}, template: Record<string, unknown> = {}) => ({
    version: 1,
    eventId: `${type}:loan1`,
    type,
    occurredAt: "2027-01-04T09:12:44.120Z",
    loanRef: "loan1",
    recipientRef: "user1",
    template: { toolName: "Cordless drill", startDate: "2027-01-10", endDate: "2027-01-12", reason: null, ...template },
    ...extra,
  });
  const parse = (body: unknown) =>
    run(snippet("Parse event"), { webhook: webhookItem(typeof body === "string" ? body : JSON.stringify(body), {}) });

  test.each([
    ["loan.requested", {}, "New request for Cordless drill (2027-01-10 → 2027-01-12)."],
    ["loan.approved", {}, "Your request for Cordless drill (2027-01-10 → 2027-01-12) was approved."],
    ["loan.declined", {}, "Your request for Cordless drill (2027-01-10 → 2027-01-12) was declined."],
    ["loan.declined", { reason: "listing_removed" }, "Your request for Cordless drill (2027-01-10 → 2027-01-12) was declined because the listing was removed."],
    ["loan.returned", {}, "The return of Cordless drill was confirmed. Thank you!"],
  ])("%s %j composes the message", (type, template, message) => {
    expect(parse(payload(type, {}, template))).toEqual({ valid: true, eventId: `${type}:loan1`, message });
  });

  test("accepts exactly what the Convex sender produces", () => {
    const event = { eventId: "loan.approved:abc", type: "loan.approved" as const, occurredAt: 1_798_761_600_000, loanId: "abc" as never, recipientId: "def" as never };
    const wire = buildEventPayload(event, { startDate: "2027-01-10", endDate: "2027-01-12", declineReason: undefined }, "Drill");
    expect(parse(wire)).toMatchObject({ valid: true, eventId: "loan.approved:abc" });
  });

  test.each([
    ["not JSON", "{nope"],
    ["an array", "[]"],
    ["an unknown field", payload("loan.approved", { admin: true })],
    ["a missing field", (() => { const { loanRef: _unused, ...rest } = payload("loan.approved"); void _unused; return rest; })()],
    ["another version", payload("loan.approved", { version: 2 })],
    ["an unknown type", payload("loan.deleted")],
    ["an eventId of another type", payload("loan.approved", { eventId: "loan.declined:loan1" })],
    ["an unknown template field", payload("loan.approved", {}, { note: "hi" })],
    ["a malformed date", payload("loan.approved", {}, { startDate: "10/01/2027" })],
    ["an unknown reason", payload("loan.declined", {}, { reason: "spam" })],
    ["an over-long tool name", payload("loan.approved", {}, { toolName: "x".repeat(121) })],
    ["an empty eventId", payload("loan.approved", { eventId: "" })],
  ])("rejects %s", (_name, body) => {
    expect(parse(body)).toEqual({ valid: false });
  });

  test("never uses a recipient from the body: the output has none", () => {
    expect(Object.keys(parse(payload("loan.approved", { recipientRef: "someone-else" })))).toEqual(["valid", "eventId", "message"]);
  });
});

describe("Prepare write-back", () => {
  const input = { eventId: "loan.approved:abc", message: "Your request for Drill (2027-01-10 → 2027-01-12) was approved.", convexSiteUrl: "http://x" };
  const prepare = (extra: Record<string, unknown> = {}) => run(snippet("Prepare write-back"), { input: { ...input, ...extra } });

  test("signs what Convex verifies, including non-ASCII text", async () => {
    const out = prepare() as { body: string; timestamp: string; nonce: string; canonical: string; attempt: number };
    const signature = "v1=" + createHmac("sha256", SECRET).update(out.canonical).digest("hex");
    const result = await verifySignature({
      secret: SECRET,
      method: "POST",
      path: "/automation/notifications",
      timestamp: out.timestamp,
      nonce: out.nonce,
      signature,
      body: new TextEncoder().encode(out.body),
      nowSeconds: Math.floor(Date.now() / 1000),
    });
    expect(result.ok).toBe(true);
    expect(out.canonical.split("\n")[5]).toBe(await sha256Hex(new TextEncoder().encode(out.body)));
    expect(JSON.parse(out.body)).toEqual({ version: 1, eventId: input.eventId, message: input.message });
  });

  test("counts attempts and uses a new nonce each time, with the same eventId", () => {
    const first = prepare() as { attempt: number; nonce: string; eventId: string };
    const second = prepare({ attempt: first.attempt }) as { attempt: number; nonce: string; eventId: string };
    expect([first.attempt, second.attempt]).toEqual([1, 2]);
    expect(second.nonce).not.toBe(first.nonce);
    expect(second.eventId).toBe(first.eventId);
  });
});

describe("Classify answer", () => {
  const classify = (response: Record<string, unknown>, attempt = 1) =>
    run(snippet("Classify answer"), { input: response, prepared: { eventId: "e", message: "m", convexSiteUrl: "u", attempt } }).route;

  test("delivered and duplicate are ok", () => {
    expect(classify({ statusCode: 200, body: { status: "delivered" } })).toBe("ok");
    expect(classify({ statusCode: 200, body: { status: "duplicate" } })).toBe("ok");
  });

  test("a 200 with an unexpected body is fatal, not a success", () => {
    expect(classify({ statusCode: 200, body: { status: "weird" } })).toBe("fatal");
    expect(classify({ statusCode: 200 })).toBe("fatal");
  });

  test.each([408, 429, 500, 503])("%i is retried", (statusCode) => {
    expect(classify({ statusCode })).toBe("retry");
  });

  test("no answer at all (network error) is retried", () => {
    expect(classify({ error: { message: "ECONNREFUSED" } })).toBe("retry");
  });

  test.each([400, 401, 404, 413])("%i is fatal", (statusCode) => {
    expect(classify({ statusCode })).toBe("fatal");
  });

  test("retries stop after 3, so the 4th attempt is the last", () => {
    expect(classify({ statusCode: 503 }, 3)).toBe("retry");
    expect(classify({ statusCode: 503 }, 4)).toBe("exhausted");
  });
});

describe("the exported file", () => {
  test("holds no secret value, only credential references", () => {
    const text = readFileSync("n8n/workflows/workflow-a-request-notifications.json", "utf8");
    expect(text).not.toContain(SECRET);
    expect(text).toContain("LendLoop inbound verify");
    expect(text).toContain("LendLoop outbound sign");
    expect(text).not.toMatch(/[0-9a-f]{64}/);
  });
});
