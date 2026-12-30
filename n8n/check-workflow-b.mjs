// Fault-injection check for Workflow B (overdue reminders) and the error
// workflow, against the real n8n in Docker, with a fake Convex that this script
// controls (docs/automation-contracts.md §3.2 to §3.4 and §5).
//
// It proves what the unit tests cannot: that n8n paginates the overdue list,
// signs every write-back with its own nonce, retries only the loan that failed,
// keeps going when one loan fails, and that the error workflow reports a failed
// run of Workflow A or B to Convex.
//
// Usage (the stack must be up: `docker compose up -d`, secrets in `.env.convex`):
//   node n8n/check-workflow-b.mjs
//
// Workflow B is started with `n8n execute` inside the container. That is not a
// manual execution of the editor, so the Error Trigger fires, as it does for the
// real 07:00 schedule. The script re-imports the workflows so that n8n calls the
// fake Convex, and imports them again at the end so that n8n calls your real
// one. Takes a few minutes.
import { execFile, execFileSync } from "node:child_process";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import http from "node:http";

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
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// --- Fake Convex ---------------------------------------------------------------

// A scenario sets `answer(path, body, calls)`, which returns { status, json } or "destroy".
let answer = () => ({ status: 200, json: {} });
let calls = []; // what n8n sent, in order
let inFlight = 0;
let maxInFlight = 0;
let reminderDelayMs = 0;

const server = http.createServer((req, res) => {
  const chunks = [];
  req.on("data", (c) => chunks.push(c));
  req.on("end", async () => {
    const body = Buffer.concat(chunks);
    const h = req.headers;
    const signatureOk =
      h["x-lendloop-signature"] === sign(OUTBOUND_SECRET, req.url, h["x-lendloop-timestamp"], h["x-lendloop-nonce"], body) &&
      Math.abs(Date.now() / 1000 - Number(h["x-lendloop-timestamp"])) <= 300;
    let parsed = null;
    try {
      parsed = JSON.parse(body.toString("utf8"));
    } catch {
      // left null: the checks below will fail on it
    }
    const call = { path: req.url, nonce: h["x-lendloop-nonce"], body: parsed, signatureOk };
    calls.push(call);
    inFlight++;
    maxInFlight = Math.max(maxInFlight, inFlight);
    if (req.url === "/automation/reminders" && reminderDelayMs > 0) await sleep(reminderDelayMs);
    inFlight--;
    const step = answer(req.url, parsed, calls) ?? { status: 200, json: {} };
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
      const res = await fetch("http://127.0.0.1:5680/webhook/lendloop/request-events", { method: "POST", body: "{}" });
      if (res.status === 401) return;
    } catch {
      // not up yet
    }
    await sleep(2000);
  }
  throw new Error("webhook did not come up within 2 minutes");
}

// Runs Workflow B once and resolves when the run ended. `n8n execute` is a
// production-style run (mode "cli"), so a failure fires the Error Trigger, which
// a manual run of the editor does not. It starts its own Code-node runner on
// another port, because the one in the Compose stack belongs to the running n8n.
// It must not block this process: the fake Convex has to keep answering.
function runWorkflowB() {
  const flags = ["-e", "N8N_RUNNERS_MODE=internal", "-e", "N8N_RUNNERS_BROKER_PORT=5699", "-e", "NODE_FUNCTION_ALLOW_BUILTIN=crypto"];
  return new Promise((resolve) => {
    // A failed run exits non-zero, which several scenarios expect.
    execFile(
      "docker",
      ["compose", "exec", "-T", ...flags, "n8n", "n8n", "execute", "--id=lendloopWorkflowB1", "--rawOutput"],
      { timeout: 180000, maxBuffer: 100 * 1024 * 1024 },
      () => resolve(),
    );
  });
}

const loans = (count, start = 1) =>
  Array.from({ length: count }, (_, i) => ({
    loanRef: `loan${String(start + i).padStart(3, "0")}`,
    toolName: `Perceuse sans fil n°${start + i} → é`,
    endDate: "2027-01-12",
    daysOverdue: 3,
  }));

const callsTo = (path) => calls.filter((c) => c.path === path);
const failureReports = () => callsTo("/automation/workflow-failures");

async function waitForReport(count = 1, seconds = 30) {
  for (let i = 0; i < seconds && failureReports().length < count; i++) await sleep(1000);
}

let failures = 0;
function report(name, ok, detail = "") {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
}

async function scenario(name, newAnswer, run, { delay = 0 } = {}) {
  answer = newAnswer;
  calls = [];
  maxInFlight = 0;
  reminderDelayMs = delay;
  const started = Date.now();
  await run(name, () => (Date.now() - started) / 1000);
}

const okList = (items, nextCursor = null) => ({ status: 200, json: { asOf: "2027-01-15", items, nextCursor } });
const recorded = { status: 200, json: { status: "recorded" } };
const recordedReport = { status: 200, json: { status: "recorded" } };

// --- Scenarios -----------------------------------------------------------------

try {
  console.log(`Pointing n8n at the fake Convex on host port ${fakePort} (restarts n8n, about 30 s)...`);
  install(`http://host.docker.internal:${fakePort}`);
  await waitForWebhook();

  await scenario("no overdue loans", () => okList([]), async (name) => {
    await runWorkflowB();
    report(`${name}: one list call, signed, with no cursor`, calls.length === 1 && calls[0].signatureOk && calls[0].body?.cursor === null && calls[0].body?.limit === 50);
    report(`${name}: nothing else was sent`, calls.length === 1);
  });

  await scenario(
    "two pages, 25 loans",
    (path, body) => {
      if (path === "/automation/overdue/list") return body.cursor === null ? okList(loans(20), "cursor-1") : okList(loans(5, 21));
      return recorded;
    },
    async (name) => {
      await runWorkflowB();
      const lists = callsTo("/automation/overdue/list");
      const reminders = callsTo("/automation/reminders");
      report(`${name}: second list call carries the cursor Convex gave`, lists.length === 2 && lists[1].body?.cursor === "cursor-1");
      report(`${name}: 25 reminders, all signed, 25 different nonces`, reminders.length === 25 && reminders.every((c) => c.signatureOk) && new Set(reminders.map((c) => c.nonce)).size === 25);
      report(`${name}: one reminder per loan, only loanRef and message sent`, new Set(reminders.map((c) => c.body?.loanRef)).size === 25 && reminders.every((c) => Object.keys(c.body).sort().join() === "loanRef,message,version"));
      report(`${name}: text is built from Convex's fields (non-ASCII intact)`, reminders[0]?.body?.message === "Reminder: Perceuse sans fil n°1 → é was due back on 2027-01-12. It is 3 days overdue.", reminders[0]?.body?.message);
      report(`${name}: batches of 10 (never more than 10 requests at once)`, maxInFlight <= 10 && maxInFlight > 1, `max ${maxInFlight} at once`);
      report(`${name}: no failure report`, failureReports().length === 0);
    },
    { delay: 400 },
  );

  await scenario(
    "duplicate and skipped answers are normal",
    (path, body) => {
      if (path === "/automation/overdue/list") return okList(loans(3));
      return body.loanRef === "loan001" ? { status: 200, json: { status: "duplicate" } } : body.loanRef === "loan002" ? { status: 200, json: { status: "skipped", reason: "not_overdue" } } : recorded;
    },
    async (name) => {
      await runWorkflowB();
      await sleep(3000);
      report(`${name}: each loan written once, nothing retried`, callsTo("/automation/reminders").length === 3);
      report(`${name}: no failure report`, failureReports().length === 0);
    },
  );

  await scenario(
    "one loan fails twice, then recovers",
    (path, body, all) => {
      if (path === "/automation/overdue/list") return okList(loans(3));
      const tries = all.filter((c) => c.path === "/automation/reminders" && c.body?.loanRef === "loan002").length;
      return body.loanRef === "loan002" && tries <= 2 ? { status: 503 } : recorded;
    },
    async (name, elapsed) => {
      await runWorkflowB();
      const byLoan = (ref) => callsTo("/automation/reminders").filter((c) => c.body?.loanRef === ref);
      report(`${name}: only the failing loan is retried`, byLoan("loan001").length === 1 && byLoan("loan002").length === 3 && byLoan("loan003").length === 1);
      report(`${name}: every retry has its own nonce and a valid signature`, new Set(byLoan("loan002").map((c) => c.nonce)).size === 3 && byLoan("loan002").every((c) => c.signatureOk));
      report(`${name}: waited 2 s then 4 s`, elapsed() >= 6, `${elapsed().toFixed(1)} s`);
      await sleep(3000);
      report(`${name}: recovered, so no failure report`, failureReports().length === 0);
    },
  );

  await scenario("a dropped connection is retried", (() => {
    let dropped = false;
    return (path) => {
      if (path === "/automation/overdue/list") return okList(loans(1));
      if (!dropped) {
        dropped = true;
        return "destroy";
      }
      return recorded;
    };
  })(), async (name) => {
    await runWorkflowB();
    report(`${name}: second try recorded`, callsTo("/automation/reminders").length === 2);
  });

  await scenario(
    "one loan keeps failing",
    (path, body) => {
      if (path === "/automation/overdue/list") return okList(loans(3));
      if (path === "/automation/workflow-failures") return recordedReport;
      return body.loanRef === "loan002" ? { status: 503 } : recorded;
    },
    async (name, elapsed) => {
      await runWorkflowB();
      await waitForReport();
      const byLoan = (ref) => callsTo("/automation/reminders").filter((c) => c.body?.loanRef === ref);
      report(`${name}: 1 try and 3 retries for the failing loan`, byLoan("loan002").length === 4, `${byLoan("loan002").length} requests`);
      report(`${name}: the other loans were not held back`, byLoan("loan001").length === 1 && byLoan("loan003").length === 1);
      report(`${name}: waited 2 + 4 + 8 s`, elapsed() >= 14, `${elapsed().toFixed(1)} s`);
      const reports = failureReports();
      report(`${name}: the error workflow sent exactly one signed report`, reports.length === 1 && reports[0].signatureOk, `${reports.length} reports`);
      const sent = reports[0]?.body ?? {};
      report(`${name}: report holds the four fields, nothing else`, Object.keys(sent).sort().join() === "executionId,lastNode,message,version,workflowName");
      report(`${name}: report names the workflow, node and a count, with no loan data`,
        sent.workflowName === "LendLoop – Overdue reminders" && sent.lastNode === "Fail: reminders failed" && sent.message === "1 of 3 reminders failed" && /^\d+$/.test(sent.executionId ?? ""),
        JSON.stringify(sent));
    },
  );

  await scenario(
    "a reminder is rejected",
    (path) => {
      if (path === "/automation/overdue/list") return okList(loans(2));
      if (path === "/automation/workflow-failures") return recordedReport;
      return { status: 400, json: { error: "invalid_request" } };
    },
    async (name) => {
      await runWorkflowB();
      await waitForReport();
      report(`${name}: a 400 is not retried (one request per loan)`, callsTo("/automation/reminders").length === 2, `${callsTo("/automation/reminders").length} requests`);
      report(`${name}: reported once, "2 of 2 reminders failed"`, failureReports().length === 1 && failureReports()[0].body?.message === "2 of 2 reminders failed");
    },
  );

  await scenario(
    "the overdue list is unavailable",
    (path) => (path === "/automation/workflow-failures" ? recordedReport : { status: 503 }),
    async (name) => {
      await runWorkflowB();
      await waitForReport();
      report(`${name}: 1 try and 3 retries, then it stops`, callsTo("/automation/overdue/list").length === 4, `${callsTo("/automation/overdue/list").length} requests`);
      report(`${name}: no reminder was written`, callsTo("/automation/reminders").length === 0);
      const reports = failureReports();
      report(`${name}: one report that says what failed`, reports.length === 1 && reports[0].body?.message === "Overdue list failed after 4 attempt(s) (HTTP 503)" && reports[0].body?.lastNode === "Fail: list unavailable", reports[0]?.body?.message);
    },
  );

  await scenario(
    "the overdue list is rejected",
    (path) => (path === "/automation/workflow-failures" ? recordedReport : { status: 401, json: { error: "unauthorized" } }),
    async (name) => {
      await runWorkflowB();
      await waitForReport();
      report(`${name}: a 401 is not retried`, callsTo("/automation/overdue/list").length === 1);
      report(`${name}: reported once`, failureReports().length === 1 && failureReports()[0].body?.message === "Overdue list failed after 1 attempt(s) (HTTP 401)");
    },
  );

  // Workflow A is linked to the same error workflow. It runs from its production
  // webhook, so this is the path n8n really uses.
  // The first report gets a 503, so this also shows the error workflow retrying.
  // It is checked here, in the long-running n8n, because a run started with
  // `n8n execute` ends its process before the error workflow's 2 s wait is over.
  await scenario(
    "Workflow A failing is reported too",
    (path, body, all) => (path === "/automation/workflow-failures" ? (all.filter((c) => c.path === path).length === 1 ? { status: 503 } : recordedReport) : { status: 503 }),
    async (name) => {
      const body = JSON.stringify({
        version: 1,
        eventId: `loan.approved:loan${randomBytes(4).toString("hex")}`,
        type: "loan.approved",
        occurredAt: new Date().toISOString(),
        loanRef: "loan1",
        recipientRef: "user1",
        template: { toolName: "Perceuse", startDate: "2027-01-10", endDate: "2027-01-12", reason: null },
      });
      const timestamp = String(Math.floor(Date.now() / 1000));
      const nonce = randomBytes(16).toString("hex");
      const path = "/webhook/lendloop/request-events";
      const res = await fetch(`http://127.0.0.1:5680${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-lendloop-timestamp": timestamp, "x-lendloop-nonce": nonce, "x-lendloop-signature": sign(INBOUND_SECRET, path, timestamp, nonce, body) },
        body,
      });
      await waitForReport(2);
      await sleep(3000);
      report(`${name}: n8n answered 503 so that Convex retries`, res.status === 503, `HTTP ${res.status}`);
      const reports = failureReports();
      report(`${name}: the report names Workflow A and is signed`, reports.length >= 1 && reports[0].body?.workflowName === "LendLoop – Request notifications" && reports.every((c) => c.signatureOk), JSON.stringify(reports[0]?.body));
      report(`${name}: the 503 on the report is retried once, with a new nonce`, reports.length === 2 && reports[0].nonce !== reports[1].nonce, `${reports.length} reports`);
    },
  );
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
