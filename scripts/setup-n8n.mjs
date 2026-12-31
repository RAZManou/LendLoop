// Loads the two signing secrets and the three workflows (A, B and the error
// workflow) into the running n8n container and publishes all three
// (docs/automation-contracts.md §1 and §5).
//
// Usage (the Compose stack must be up: `docker compose up -d`):
//   node scripts/setup-n8n.mjs
//
// Secrets come from `.env.convex`, the one file that holds them, so the value
// n8n verifies with is the value Convex signs with. They are written to a
// temporary file, copied into the container, imported, and deleted again.
// The Convex URL that n8n calls is read from `.env.local`; override it with
// N8N_CONVEX_SITE_URL (for example for a cloud deployment).
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// The error workflow comes first: Workflows A and B name it in their settings.
const WORKFLOWS = [
  { file: "n8n/workflows/error-workflow.json", id: "lendloopErrorFlow1", publish: true },
  { file: "n8n/workflows/workflow-a-request-notifications.json", id: "lendloopWorkflowA1", publish: true },
  { file: "n8n/workflows/workflow-b-overdue-reminders.json", id: "lendloopWorkflowB1", publish: true },
];

function readEnvFile(path) {
  const values = {};
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (match) values[match[1]] = match[2];
  }
  return values;
}

const compose = (...args) => execFileSync("docker", ["compose", ...args], { encoding: "utf8" });
const n8n = (...args) => compose("exec", "-T", "n8n", "n8n", ...args);

const convexEnv = readEnvFile(".env.convex");
for (const name of ["LENDLOOP_TO_N8N_SECRET", "N8N_TO_LENDLOOP_SECRET"]) {
  if (!convexEnv[name] || convexEnv[name].startsWith("replace")) {
    console.error(`${name} is missing in .env.convex. See .env.convex.example.`);
    process.exit(1);
  }
}

// A container reaches the host through host.docker.internal, not 127.0.0.1.
let siteUrl = process.env.N8N_CONVEX_SITE_URL || readEnvFile(".env.local").NEXT_PUBLIC_CONVEX_SITE_URL;
if (!siteUrl) {
  console.error("Set NEXT_PUBLIC_CONVEX_SITE_URL in .env.local (run `npm run dev` once), or N8N_CONVEX_SITE_URL.");
  process.exit(1);
}
siteUrl = siteUrl.replace(/\/$/, "").replace(/\/\/(127\.0\.0\.1|localhost)/, "//host.docker.internal");

const workflows = WORKFLOWS.map(({ file }) => JSON.parse(readFileSync(file, "utf8"))[0]);
for (const workflow of workflows) {
  for (const node of workflow.nodes) {
    if (node.name === "Config") {
      node.parameters.assignments.assignments[0].value = siteUrl;
    }
  }
}

const dir = mkdtempSync(join(tmpdir(), "lendloop-n8n-"));
try {
  const credFile = join(dir, "credentials.json");
  const workflowFile = join(dir, "workflows.json");
  writeFileSync(
    credFile,
    JSON.stringify([
      { id: "lendloopInbound01", name: "LendLoop inbound verify", type: "crypto", data: { hmacSecret: convexEnv.LENDLOOP_TO_N8N_SECRET } },
      { id: "lendloopOutbound1", name: "LendLoop outbound sign", type: "crypto", data: { hmacSecret: convexEnv.N8N_TO_LENDLOOP_SECRET } },
    ]),
    { mode: 0o600 },
  );
  writeFileSync(workflowFile, JSON.stringify(workflows));
  compose("cp", credFile, "n8n:/tmp/lendloop-credentials.json");
  compose("cp", workflowFile, "n8n:/tmp/lendloop-workflows.json");
  try {
    n8n("import:credentials", "--input=/tmp/lendloop-credentials.json");
    n8n("import:workflow", "--input=/tmp/lendloop-workflows.json");
  } finally {
    compose("exec", "-T", "n8n", "rm", "-f", "/tmp/lendloop-credentials.json", "/tmp/lendloop-workflows.json");
  }
  // n8n only runs a published error workflow ("not active and cannot be executed" otherwise).
  for (const { id, publish } of WORKFLOWS) {
    if (publish) n8n("publish:workflow", `--id=${id}`);
  }
  // Publishing is only picked up by a running n8n after a restart.
  compose("restart", "n8n");
} finally {
  rmSync(dir, { recursive: true, force: true });
}
console.log(`Workflows A, B and the error workflow imported and published. n8n will call Convex at ${siteUrl}.`);
console.log("Wait about 30 seconds for n8n to restart before sending events.");
