// M1.2 integration spike. Not production code: it answers two questions before the
// real signing library (M4.1) is written.
//   1. Does n8n's Webhook "Raw Body" give the exact bytes that were sent, and does the
//      Crypto-node HMAC match an HMAC computed with Web Crypto (what Convex will use)?
//   2. Can the n8n container reach a server running on the host?
//
// Usage (the stack must be up: `docker compose up -d`):
//   node n8n/spike/run-spike.mjs
//
// The secret below is a fixture that is used nowhere else (see docs/automation-contracts.md).
import { execFile, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, writeFileSync } from "node:fs";
import net from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const SECRET = "test-secret-do-not-use-0000000000";
const WORKFLOW_ID = "spike0000000001";
const PATH = "/webhook/lendloop/spike";
const URL = `http://127.0.0.1:5680${PATH}`;

const execFileAsync = promisify(execFile);
const compose = (...args) =>
  execFileSync("docker", ["compose", ...args], { encoding: "utf8" });
const n8n = (...args) => compose("exec", "-T", "n8n", "n8n", ...args);

// --- The same computation Convex will do, with Web Crypto -------------------

const hex = (buf) => Buffer.from(buf).toString("hex");

async function sign(secret, { timestamp, nonce, body }) {
  const bodyHash = createHash("sha256").update(body).digest("hex");
  const canonical = ["v1", "POST", PATH, timestamp, nonce, bodyHash].join("\n");
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(canonical));
  return { bodyHash, signature: `v1=${hex(mac)}` };
}

// --- Setup: import the fixture credential and the workflow, publish, restart --

function setup() {
  const dir = mkdtempSync(join(tmpdir(), "lendloop-spike-"));
  const credFile = join(dir, "credentials.json");
  writeFileSync(
    credFile,
    JSON.stringify([
      {
        id: "spikeCrypto0001",
        name: "Spike HMAC (fixture secret)",
        type: "crypto",
        data: { hmacSecret: SECRET },
      },
    ]),
  );
  compose("cp", credFile, "n8n:/tmp/spike-credentials.json");
  compose("cp", "n8n/spike/spike-workflow.json", "n8n:/tmp/spike-workflow.json");
  n8n("import:credentials", "--input=/tmp/spike-credentials.json");
  n8n("import:workflow", "--input=/tmp/spike-workflow.json");
  n8n("publish:workflow", `--id=${WORKFLOW_ID}`);
  // Publishing is only picked up by a running n8n after a restart.
  compose("restart", "n8n");
}

async function waitForWebhook() {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(URL, { method: "POST", body: "{}" });
      // 404 = webhook not registered yet, 502 = n8n still restarting. An unsigned
      // request that reaches the workflow answers 200 with match=false.
      if (res.status === 200) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error("webhook did not come up within 2 minutes");
}

// --- Vectors ------------------------------------------------------------------

const utf8 = (s) => new TextEncoder().encode(s);

const bodies = {
  "compact JSON": utf8('{"eventId":"approved:abc","loanId":"abc"}'),
  "pretty JSON, CRLF, trailing newline": utf8('{\r\n  "a": 1,\r\n  "b": [1, 2]\r\n}\r\n'),
  "key order and duplicate keys": utf8('{"b":1,"a":2,"a":3}'),
  "unicode, composed and decomposed é": utf8('{"name":"Zoë 🛠️ 工具","n":"e\u0301","m":"\u00e9"}'),
  "escapes and number forms": utf8('{"s":"\\u00e9\\/\\n","x":1.0,"y":1e3,"z":12345678901234567890}'),
  "empty object": utf8("{}"),
  "16 KiB body": utf8(JSON.stringify({ pad: "x".repeat(16 * 1024 - 10) })),
};

async function post(body, headers) {
  const res = await fetch(URL, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body,
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}

let failures = 0;
function report(name, ok, detail = "") {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
}

async function runVectors() {
  const now = () => String(Math.floor(Date.now() / 1000));
  let n = 0;
  const fresh = () => ({ timestamp: now(), nonce: (++n).toString(16).padStart(32, "0") });

  for (const [name, body] of Object.entries(bodies)) {
    const meta = fresh();
    const { bodyHash, signature } = await sign(SECRET, { ...meta, body });
    const { status, json } = await post(body, {
      "x-lendloop-timestamp": meta.timestamp,
      "x-lendloop-nonce": meta.nonce,
      "x-lendloop-signature": signature,
    });
    const sameBytes = json && Buffer.from(json.rawBodyBase64, "base64").equals(Buffer.from(body));
    report(`raw bytes identical: ${name}`, status === 200 && sameBytes, `HTTP ${status}`);
    report(`body sha256 matches: ${name}`, json?.bodySha256 === bodyHash);
    report(`HMAC matches Web Crypto: ${name}`, json?.match === true);
  }

  // Negative cases: the workflow must say "no match".
  const body = bodies["compact JSON"];
  const meta = fresh();
  const good = await sign(SECRET, { ...meta, body });
  const headers = (signature) => ({
    "x-lendloop-timestamp": meta.timestamp,
    "x-lendloop-nonce": meta.nonce,
    ...(signature ? { "x-lendloop-signature": signature } : {}),
  });

  // Flip one bit inside a string value, so the body is still valid JSON.
  const tampered = Buffer.from(body);
  tampered[tampered.indexOf("abc")] ^= 1;
  const t = await post(tampered, headers(good.signature));
  report("body changed by one byte: no match", t.json?.match === false);

  const w = await sign("another-secret-0000000000000000", { ...meta, body });
  const wrong = await post(body, headers(w.signature));
  report("wrong secret: no match", wrong.json?.match === false);

  const missing = await post(body, headers(null));
  report("missing signature header: no match", missing.json?.match === false);

  const upper = await post(body, headers(good.signature.replace(/[a-f]/g, (c) => c.toUpperCase())));
  report("uppercase hex: no match", upper.json?.match === false);

  // n8n parses JSON before the workflow runs: a malformed body never reaches the
  // signature check (it is rejected with 422, and nothing is processed).
  const broken = await post(utf8('{"a":'), headers(good.signature));
  report("malformed JSON is rejected by n8n before the workflow (422)", broken.status === 422, `HTTP ${broken.status}`);

  // The proxy must only forward POST on the lendloop webhook path.
  const get = await fetch(URL);
  report("proxy: GET on the webhook path is 404", get.status === 404);
  const editor = await fetch("http://127.0.0.1:5680/");
  report("proxy: editor root is 404", editor.status === 404);
  const rest = await fetch("http://127.0.0.1:5680/rest/settings");
  report("proxy: /rest/* is 404", rest.status === 404);
}

// --- Network: can the container reach a server on the host? --------------------

function listen(host) {
  return new Promise((resolve) => {
    const server = net.createServer((socket) => {
      socket.end("HTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: close\r\n\r\nok");
    });
    server.listen(0, host, () => resolve(server));
  });
}

// Async on purpose: the test server lives in this process, so a blocking call would
// stop it from answering.
async function reachableFromContainer(port) {
  try {
    const { stdout } = await execFileAsync("docker", [
      "compose", "exec", "-T", "n8n",
      "node", "-e",
      `fetch("http://host.docker.internal:${port}/",{signal:AbortSignal.timeout(3000)}).then(r=>r.text()).then(t=>process.stdout.write(t)).catch(()=>process.exit(1))`,
    ]);
    return stdout === "ok";
  } catch {
    return false;
  }
}

async function runNetwork() {
  for (const host of ["127.0.0.1", "0.0.0.0"]) {
    const server = await listen(host);
    const { port } = server.address();
    const ok = await reachableFromContainer(port);
    server.close();
    console.log(`INFO  host server bound to ${host}: ${ok ? "reachable" : "NOT reachable"} from the n8n container via host.docker.internal`);
  }
}

setup();
await waitForWebhook();
await runVectors();
await runNetwork();
console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) FAILED.`);
process.exit(failures === 0 ? 0 : 1);
