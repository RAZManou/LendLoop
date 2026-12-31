// Fault-injection check for Workflow A against the real n8n in Docker, with a
// fake Convex that this script controls (docs/automation-contracts.md §2, §3.1, §5).
//
// It proves what the unit tests cannot: that n8n really verifies the inbound
// signature, signs the write-back with a new nonce on every attempt, retries
// 5xx and network errors, and gives up at once on a rejected request.
//
// Usage (the stack must be up: `docker compose up -d`, secrets in `.env.convex`):
//   node n8n/check-workflow-a.mjs
//
// It re-imports the workflow so that n8n calls the fake Convex, and imports it
// again at the end so that n8n calls your real one. Takes about a minute.
import { execFileSync } from "node:child_process";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import http from "node:http";

const WEBHOOK_PATH = "/webhook/lendloop/request-events";
const WEBHOOK_URL = `http://127.0.0.1:5680${WEBHOOK_PATH}`;

const env = Object.fromEntries(
  readFileSync(".env.convex", "utf8")
    .split("\n")
    .map((line) => /^([A-Z0-9_]+)=(.*)$/.exec(line.trim()))
    .filter(Boolean)
    .map((m) => [m[1], m[2]]),
);
const INBOUND_SECRET = env.LENDLOOP_TO_N8N_SECRET;
const OUTBOUND_SECRET = env.N8N_TO_LENDLOOP_SECRET;

const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const sign = (secret, path, timestamp, nonce, body) =>
  "v1=" + createHmac("sha256", secret).update(["v1", "POST", path, timestamp, nonce, sha256(body)].join("\n")).digest("hex");

// --- Fake Convex ---------------------------------------------------------------

let script = []; // what to answer, in order; the last entry repeats
let seen = []; // what n8n sent

const server = http.createServer((req, res) => {
  const chunks = [];
  req.on("data", (c) => chunks.push(c));
  req.on("end", () => {
    const body = Buffer.concat(chunks);
    const h = req.headers;
    // Since M4.3 a failed run also fires the error workflow, which reports to this
    // endpoint. Those reports are not write-backs, so they are answered apart
    // (check-workflow-b.mjs is the one that checks them).
    if (req.url === "/automation/workflow-failures") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ status: "recorded" }));
      return;
    }
    const signatureOk =
      h["x-lendloop-signature"] === sign(OUTBOUND_SECRET, req.url, h["x-lendloop-timestamp"], h["x-lendloop-nonce"], body) &&
      Math.abs(Date.now() / 1000 - Number(h["x-lendloop-timestamp"])) <= 300;
    seen.push({ url: req.url, nonce: h["x-lendloop-nonce"], body: body.toString("utf8"), signatureOk, at: Date.now() });
    const step = script[Math.min(seen.length - 1, script.length - 1)] ?? { status: 200, json: { status: "delivered" } };
    if (step === "destroy") {
      req.socket.destroy();
      return;
    }
    res.writeHead(step.status, { "content-type": "application/json" });
    res.end(JSON.stringify(step.json ?? {}));
  });
});
await new Promise((resolve) => server.listen(0, "0.0.0.0", resolve));
const fakePort = server.address().port;

// --- Helpers -------------------------------------------------------------------

function install(siteUrl) {
  execFileSync("node", ["scripts/setup-n8n.mjs"], { env: { ...process.env, N8N_CONVEX_SITE_URL: siteUrl }, stdio: "pipe" });
}

async function waitForWebhook() {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(WEBHOOK_URL, { method: "POST", body: "{}" });
      if (res.status === 401) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error("webhook did not come up within 2 minutes");
}

const event = (type = "loan.approved", extra = {}) => ({
  version: 1,
  eventId: `${type}:loan${randomBytes(4).toString("hex")}`,
  type,
  occurredAt: new Date().toISOString(),
  loanRef: "loan1",
  recipientRef: "user1",
  template: { toolName: "Perceuse sans fil → é", startDate: "2027-01-10", endDate: "2027-01-12", reason: null },
  ...extra,
});

// Sends like Convex does. `options` break one thing at a time.
async function send(payload, options = {}) {
  let body = typeof payload === "string" ? payload : JSON.stringify(payload);
  const timestamp = String(Math.floor(Date.now() / 1000) - (options.age ?? 0));
  const nonce = randomBytes(16).toString("hex");
  const signature = sign(options.secret ?? INBOUND_SECRET, WEBHOOK_PATH, timestamp, nonce, body);
  if (options.tamper) body = body.replace("loan1", "loan2");
  const res = await fetch(WEBHOOK_URL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-lendloop-timestamp": timestamp,
      "x-lendloop-nonce": nonce,
      ...(options.noSignature ? {} : { "x-lendloop-signature": signature }),
    },
    body,
  });
  return { status: res.status, json: await res.json().catch(() => null), body: payload };
}

let failures = 0;
function report(name, ok, detail = "") {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
}

async function scenario(name, steps, run) {
  script = steps;
  seen = [];
  const started = Date.now();
  await run(name, () => (Date.now() - started) / 1000);
}

// --- Scenarios -----------------------------------------------------------------

try {
  console.log(`Pointing n8n at the fake Convex on host port ${fakePort} (restarts n8n, about 30 s)...`);
  install(`http://host.docker.internal:${fakePort}`);
  await waitForWebhook();

  await scenario("delivered", [{ status: 200, json: { status: "delivered" } }], async (name) => {
    const payload = event();
    const r = await send(payload);
    report(`${name}: n8n answers 200 delivered`, r.status === 200 && r.json?.status === "delivered", `HTTP ${r.status}`);
    report(`${name}: exactly one write-back, correctly signed`, seen.length === 1 && seen[0].signatureOk);
    const written = JSON.parse(seen[0]?.body ?? "{}");
    report(`${name}: write-back keeps the eventId and the exact text (non-ASCII intact)`,
      written.eventId === payload.eventId && written.message === "Your request for Perceuse sans fil → é (2027-01-10 → 2027-01-12) was approved.");
    report(`${name}: write-back goes to /automation/notifications`, seen[0]?.url === "/automation/notifications");
  });

  await scenario("duplicate", [{ status: 200, json: { status: "duplicate" } }], async (name) => {
    const r = await send(event());
    report(`${name}: n8n passes duplicate through as 200`, r.status === 200 && r.json?.status === "duplicate");
  });

  await scenario("retry after 503, 503", [{ status: 503 }, { status: 503 }, { status: 200, json: { status: "delivered" } }], async (name, elapsed) => {
    const payload = event();
    const r = await send(payload);
    report(`${name}: n8n answers 200 after the third try`, r.status === 200 && r.json?.status === "delivered", `HTTP ${r.status}`);
    report(`${name}: 3 requests, 3 different nonces, all signed`, seen.length === 3 && new Set(seen.map((s) => s.nonce)).size === 3 && seen.every((s) => s.signatureOk));
    report(`${name}: the same eventId on every try`, seen.every((s) => JSON.parse(s.body).eventId === payload.eventId));
    report(`${name}: waited about 2 s then 4 s`, elapsed() >= 6, `${elapsed().toFixed(1)} s`);
  });

  await scenario("network error then ok", ["destroy", { status: 200, json: { status: "delivered" } }], async (name) => {
    const r = await send(event());
    report(`${name}: a dropped connection is retried`, r.status === 200 && seen.length === 2, `HTTP ${r.status}, ${seen.length} requests`);
  });

  await scenario("Convex keeps failing", [{ status: 503 }], async (name, elapsed) => {
    const r = await send(event());
    report(`${name}: n8n answers 503 so that Convex retries`, r.status === 503, `HTTP ${r.status}`);
    report(`${name}: 1 try and 3 retries, then it stops`, seen.length === 4, `${seen.length} requests`);
    report(`${name}: waited 2 + 4 + 8 s`, elapsed() >= 14, `${elapsed().toFixed(1)} s`);
  });

  await scenario("429 is retried", [{ status: 429 }, { status: 200, json: { status: "delivered" } }], async (name) => {
    const r = await send(event());
    report(`${name}`, r.status === 200 && seen.length === 2);
  });

  await scenario("write-back rejected", [{ status: 404, json: { error: "unknown_event" } }], async (name) => {
    const r = await send(event());
    report(`${name}: n8n answers 422 and does not retry`, r.status === 422 && seen.length === 1, `HTTP ${r.status}, ${seen.length} requests`);
  });

  await scenario("write-back 401", [{ status: 401, json: { error: "unauthorized" } }], async (name) => {
    const r = await send(event());
    report(`${name}: not retried`, r.status === 422 && seen.length === 1);
  });

  // Rejected before any write-back: the fake Convex must see nothing.
  await scenario("inbound rejections", [], async (name) => {
    const cases = [
      ["tampered body", await send(event(), { tamper: true }), 401],
      ["wrong secret", await send(event(), { secret: "another-secret-0000000000000000" }), 401],
      ["stale timestamp", await send(event(), { age: 301 }), 401],
      ["missing signature", await send(event(), { noSignature: true }), 401],
      ["too large", await send(JSON.stringify({ pad: "x".repeat(17 * 1024) })), 413],
    ];
    for (const [label, r, expected] of cases) {
      report(`${name}: ${label} is ${expected}`, r.status === expected, `HTTP ${r.status}`);
    }
    const unknownField = await send({ ...event(), admin: true });
    report(`${name}: signed but unknown field is 400`, unknownField.status === 400, `HTTP ${unknownField.status}`);
    const badType = await send(event("loan.deleted"));
    report(`${name}: signed but unknown type is 400`, badType.status === 400, `HTTP ${badType.status}`);
    report(`${name}: none of them reached Convex`, seen.length === 0, `${seen.length} write-backs`);
  });

  await scenario("replay inside the window", [{ status: 200, json: { status: "duplicate" } }], async (name) => {
    // n8n keeps no nonce store: a replay only repeats the idempotent write-back.
    const payload = event();
    const a = await send(payload);
    const b = await send(payload);
    report(`${name}: both answered, and each write-back used its own nonce`,
      a.status === 200 && b.status === 200 && seen.length === 2 && seen[0].nonce !== seen[1].nonce);
  });
} finally {
  server.close();
  console.log("Pointing n8n back at your Convex (restarts n8n)...");
  try {
    install("");
  } catch {
    // setup falls back to .env.local when the override is empty
  }
}

console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) FAILED.`);
process.exit(failures === 0 ? 0 : 1);
