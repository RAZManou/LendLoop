// @vitest-environment node
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { parseFailureBody, parseOverdueListBody, parseReminderBody } from "../../convex/lib/automationBodies";
import { verifySignature } from "../../convex/lib/signing";
import vectors from "./signing.vectors.json";

// Same approach as workflowA.test.ts: the Code nodes of Workflow B and of the
// error workflow run in n8n's task runner, so each snippet is read from the
// exported JSON and run in a function that stands in for the runner. What is
// tested is the file that gets imported. The Crypto nodes are replaced by node:crypto.

type WorkflowNode = { name: string; type: string; parameters: Record<string, unknown> & { jsCode?: string } };
type Workflow = { settings: { errorWorkflow?: string }; nodes: WorkflowNode[]; connections: Record<string, { main: { node: string }[][] }> };
const load = (file: string) => (JSON.parse(readFileSync(`n8n/workflows/${file}`, "utf8")) as Workflow[])[0]!;
const workflowB = load("workflow-b-overdue-reminders.json");
const errorWorkflow = load("error-workflow.json");

function snippet(workflow: Workflow, name: string): string {
  const code = workflow.nodes.find((node) => node.name === name)?.parameters.jsCode;
  if (code === undefined) throw new Error(`no Code node named ${name}`);
  return code;
}

type Json = Record<string, unknown>;
// `nodes` holds what `$('Node name')` returns: the items of that node's latest run.
function run(code: string, input: Json[], nodes: Record<string, Json[]> = {}): Json[] {
  const items = (list: Json[]) => list.map((json) => ({ json }));
  const $ = (name: string) => {
    const list = items(nodes[name] ?? []);
    return { first: () => list[0], last: () => list.at(-1), all: () => list };
  };
  const $input = { first: () => items(input)[0], all: () => items(input) };
  const fn = new Function("$", "$input", "require", code);
  return (fn($, $input, require) as { json: Json }[]).map((item) => item.json);
}

const SECRET = vectors.secret;
const SITE = "http://host.docker.internal:3211";

// Checks what Convex checks: path, fresh timestamp, signature over the exact body bytes.
async function expectConvexAccepts(out: Json, path: string) {
  const signature = "v1=" + createHmac("sha256", SECRET).update(out.canonical as string).digest("hex");
  const result = await verifySignature({
    secret: SECRET,
    method: "POST",
    path,
    timestamp: out.timestamp as string,
    nonce: out.nonce as string,
    signature,
    body: new TextEncoder().encode(out.body as string),
    nowSeconds: Math.floor(Date.now() / 1000),
  });
  expect(result.ok).toBe(true);
}

describe("Prepare list", () => {
  const prepare = (extra: Json = {}) => run(snippet(workflowB, "Prepare list"), [{ convexSiteUrl: SITE, ...extra }])[0]!;

  test("signs a body that Convex accepts and that matches its parser", async () => {
    const out = prepare();
    await expectConvexAccepts(out, "/automation/overdue/list");
    expect(parseOverdueListBody(JSON.parse(out.body as string))).toEqual({ cursor: null, limit: 50 });
  });

  test("sends the cursor of the previous page, and a new nonce on a retry", () => {
    const first = prepare({ cursor: "abc", page: 2 });
    const retry = prepare({ cursor: "abc", page: 2, attempt: first.attempt });
    expect(JSON.parse(first.body as string).cursor).toBe("abc");
    expect([first.attempt, retry.attempt]).toEqual([1, 2]);
    expect(retry.nonce).not.toBe(first.nonce);
  });
});

describe("Classify list answer", () => {
  const item = { loanRef: "j57a", toolName: "Drill", endDate: "2027-01-12", daysOverdue: 3 };
  const classify = (response: Json, attempt = 1) =>
    run(snippet(workflowB, "Classify list answer"), [response], {
      "Prepare list": [{ convexSiteUrl: SITE, cursor: null, page: 1, collected: [], attempt }],
    })[0]!;
  const page = (items: unknown[], nextCursor: string | null = null) => ({ statusCode: 200, body: { asOf: "2027-01-15", items, nextCursor } });

  test("a well-formed page is ok, and carries its items and cursor", () => {
    expect(classify(page([item], "next"))).toMatchObject({ route: "ok", items: [item], nextCursor: "next" });
    expect(classify(page([]))).toMatchObject({ route: "ok", items: [], nextCursor: null });
  });

  test.each([
    ["no body", { statusCode: 200 }],
    ["items that are not a list", { statusCode: 200, body: { items: "x", nextCursor: null } }],
    ["a missing cursor field", { statusCode: 200, body: { items: [] } }],
    ["an item without loanRef", page([{ ...item, loanRef: "" }])],
    ["an item with a bad date", page([{ ...item, endDate: "12/01/2027" }])],
    ["an item overdue by zero days", page([{ ...item, daysOverdue: 0 }])],
  ])("a 200 with %s is a failure, not a success", (_name, response) => {
    expect(classify(response as Json).route).toBe("fail");
  });

  test.each([408, 429, 500, 503])("%i is retried", (statusCode) => {
    expect(classify({ statusCode }).route).toBe("retry");
  });

  test("no answer at all (network error) is retried", () => {
    expect(classify({ error: { message: "ECONNREFUSED" } }).route).toBe("retry");
  });

  test.each([400, 401, 404, 413])("%i is not retried", (statusCode) => {
    expect(classify({ statusCode }).route).toBe("fail");
  });

  test("retries stop after 3, so the 4th attempt is the last", () => {
    expect(classify({ statusCode: 503 }, 3).route).toBe("retry");
    expect(classify({ statusCode: 503 }, 4)).toMatchObject({ route: "fail", attempt: 4, convexStatus: 503 });
  });
});

describe("Collect page and Build reminders", () => {
  test("pages add up, and the loop goes on while Convex gives a cursor", () => {
    const first = { loanRef: "a", toolName: "Drill", endDate: "2027-01-12", daysOverdue: 3 };
    const second = { loanRef: "b", toolName: "Saw", endDate: "2027-01-13", daysOverdue: 2 };
    const collect = (collected: Json[], items: Json[], nextCursor: string | null) =>
      run(snippet(workflowB, "Collect page"), [{ convexSiteUrl: SITE, collected, items, nextCursor, page: 1 }])[0]!;
    const one = collect([], [first], "c1");
    expect(one).toMatchObject({ collected: [first], cursor: "c1", page: 2, attempt: 0, more: true });
    const two = collect(one.collected as Json[], [second], null);
    expect(two).toMatchObject({ collected: [first, second], more: false });
  });

  test("one item per loan, with the text composed from Convex's fields", () => {
    const out = run(snippet(workflowB, "Build reminders"), [
      {
        convexSiteUrl: SITE,
        collected: [
          { loanRef: "a", toolName: "Perceuse → é", endDate: "2027-01-12", daysOverdue: 1 },
          { loanRef: "b", toolName: "Saw", endDate: "2027-01-10", daysOverdue: 5 },
        ],
      },
    ]);
    expect(out).toEqual([
      { convexSiteUrl: SITE, loanRef: "a", attempt: 0, message: "Reminder: Perceuse → é was due back on 2027-01-12. It is 1 day overdue." },
      { convexSiteUrl: SITE, loanRef: "b", attempt: 0, message: "Reminder: Saw was due back on 2027-01-10. It is 5 days overdue." },
    ]);
  });

  test("no overdue loan means no item, so nothing runs after it", () => {
    expect(run(snippet(workflowB, "Build reminders"), [{ convexSiteUrl: SITE, collected: [] }])).toEqual([]);
  });

  test("the longest possible text still fits the 500-character bound of Convex", () => {
    const [out] = run(snippet(workflowB, "Build reminders"), [
      { convexSiteUrl: SITE, collected: [{ loanRef: "a", toolName: "x".repeat(120), endDate: "2027-01-12", daysOverdue: 99999 }] },
    ]);
    expect(parseReminderBody({ version: 1, loanRef: out!.loanRef, message: out!.message })).not.toBeNull();
  });
});

describe("Prepare reminder", () => {
  const loans = [
    { convexSiteUrl: SITE, loanRef: "a", message: "Reminder A" },
    { convexSiteUrl: SITE, loanRef: "b", message: "Reminder B", attempt: 1 },
  ];
  const prepare = (input: Json[]) => run(snippet(workflowB, "Prepare reminder"), input);

  test("signs every loan separately, with bodies that match the Convex parser", async () => {
    const out = prepare(loans);
    expect(out).toHaveLength(2);
    expect(out[0]!.nonce).not.toBe(out[1]!.nonce);
    for (const [i, signed] of out.entries()) {
      await expectConvexAccepts(signed, "/automation/reminders");
      expect(parseReminderBody(JSON.parse(signed.body as string))).toEqual({ loanRef: loans[i]!.loanRef, message: loans[i]!.message });
    }
  });

  test("counts attempts per loan", () => {
    expect(prepare(loans).map((o) => o.attempt)).toEqual([1, 2]);
  });
});

describe("Classify reminder answers", () => {
  const sent = (...attempts: number[]) => attempts.map((attempt, i) => ({ convexSiteUrl: SITE, loanRef: `loan${i}`, message: "m", attempt }));
  const classify = (responses: Json[], prepared: Json[]) =>
    run(snippet(workflowB, "Classify reminder answers"), responses, { "Prepare reminder": prepared });

  test("answer i is matched with request i", () => {
    const out = classify(
      [{ statusCode: 200, body: { status: "recorded" } }, { statusCode: 503 }, { statusCode: 200, body: { status: "duplicate" } }, { statusCode: 400 }],
      sent(1, 1, 1, 1),
    );
    expect(out.map((o) => [o.loanRef, o.outcome])).toEqual([
      ["loan0", "recorded"],
      ["loan1", "retry"],
      ["loan2", "duplicate"],
      ["loan3", "failed"],
    ]);
  });

  test("skipped is a normal answer, not a failure", () => {
    expect(classify([{ statusCode: 200, body: { status: "skipped", reason: "not_overdue" } }], sent(1))[0]!.outcome).toBe("skipped");
  });

  test("a 200 with an unexpected body is a failure", () => {
    expect(classify([{ statusCode: 200, body: { status: "weird" } }, { statusCode: 200 }], sent(1, 1)).map((o) => o.outcome)).toEqual(["failed", "failed"]);
  });

  test("a network error is retried, and the answer carries what the retry needs", () => {
    expect(classify([{ error: { message: "ECONNREFUSED" } }], sent(2))[0]).toEqual({
      outcome: "retry",
      convexStatus: 0,
      convexSiteUrl: SITE,
      loanRef: "loan0",
      message: "m",
      attempt: 2,
    });
  });

  test("retries stop after 3 for each loan on its own", () => {
    const out = classify([{ statusCode: 503 }, { statusCode: 503 }], sent(3, 4));
    expect(out.map((o) => o.outcome)).toEqual(["retry", "failed"]);
  });

  test.each([401, 404, 413, 422])("%i is not retried", (statusCode) => {
    expect(classify([{ statusCode }], sent(1))[0]!.outcome).toBe("failed");
  });
});

describe("Summarize", () => {
  test("counts the verdicts, and a failure shows in the total", () => {
    const outcomes = ["recorded", "recorded", "duplicate", "skipped", "failed"].map((outcome) => ({ outcome }));
    expect(run(snippet(workflowB, "Summarize"), outcomes)).toEqual([{ total: 5, recorded: 2, duplicate: 1, skipped: 1, failed: 1 }]);
  });
});

describe("error workflow: Sanitize", () => {
  const sanitize = (data: Json) => run(snippet(errorWorkflow, "Sanitize"), [data])[0]!;
  const failed = {
    workflow: { id: "w1", name: "LendLoop – Overdue reminders" },
    execution: { id: "139", lastNodeExecuted: "Fail: reminders failed", error: { message: "1 of 3 reminders failed", stack: "at secret.js:1" } },
  };

  test("keeps four fields and drops the stack", () => {
    expect(sanitize(failed)).toEqual({
      workflowName: "LendLoop – Overdue reminders",
      executionId: "139",
      lastNode: "Fail: reminders failed",
      message: "1 of 3 reminders failed",
    });
  });

  test("the result is accepted by the Convex parser", () => {
    expect(parseFailureBody({ version: 1, ...sanitize(failed) })).not.toBeNull();
  });

  test("masks links, collapses white space and bounds every field", () => {
    const out = sanitize({
      workflow: { name: "w".repeat(500) },
      execution: { id: 1234, lastNodeExecuted: "n".repeat(500), error: { message: "failed at http://host:3211/x?token=abc\n\n  and https://other.test/y " + "z".repeat(900) } },
    });
    expect(out.message).toMatch(/^failed at \[url\] and \[url\] z+/);
    expect(out.message).not.toContain("token");
    expect((out.message as string).length).toBe(500);
    expect((out.workflowName as string).length).toBe(120);
    expect((out.lastNode as string).length).toBe(120);
    expect(out.executionId).toBe("1234");
    expect(parseFailureBody({ version: 1, ...out })).not.toBeNull();
  });

  test("an empty or missing field becomes a placeholder, so Convex still accepts the report", () => {
    const out = sanitize({});
    expect(out).toEqual({ workflowName: "unknown", executionId: "unknown", lastNode: "unknown", message: "unknown error" });
    expect(parseFailureBody({ version: 1, ...out })).not.toBeNull();
  });
});

describe("error workflow: Prepare report", () => {
  test("signs a body that Convex accepts, with a new nonce on a retry", async () => {
    const report = { workflowName: "W", executionId: "1", lastNode: "N", message: "boom", convexSiteUrl: SITE };
    const prepare = (extra: Json = {}) => run(snippet(errorWorkflow, "Prepare report"), [{ ...report, ...extra }])[0]!;
    const first = prepare();
    const retry = prepare({ attempt: first.attempt });
    await expectConvexAccepts(first, "/automation/workflow-failures");
    expect(JSON.parse(first.body as string)).toEqual({ version: 1, workflowName: "W", executionId: "1", lastNode: "N", message: "boom" });
    expect([first.attempt, retry.attempt]).toEqual([1, 2]);
    expect(retry.nonce).not.toBe(first.nonce);
  });
});

describe("error workflow: Classify answer", () => {
  const classify = (response: Json, attempt = 1) =>
    run(snippet(errorWorkflow, "Classify answer"), [response], {
      "Prepare report": [{ convexSiteUrl: SITE, workflowName: "W", executionId: "1", lastNode: "N", message: "m", attempt }],
    })[0]!.route;

  test("only a recorded report is ok", () => {
    expect(classify({ statusCode: 200, body: { status: "recorded" } })).toBe("ok");
    expect(classify({ statusCode: 200, body: { status: "other" } })).toBe("fail");
  });

  test("retries 5xx, 429 and network errors up to 3 times, and not a 4xx", () => {
    expect(classify({ statusCode: 503 })).toBe("retry");
    expect(classify({ statusCode: 429 })).toBe("retry");
    expect(classify({ error: { message: "ECONNREFUSED" } })).toBe("retry");
    expect(classify({ statusCode: 503 }, 4)).toBe("fail");
    expect(classify({ statusCode: 401 })).toBe("fail");
  });
});

describe("the exported files", () => {
  const files = ["workflow-a-request-notifications.json", "workflow-b-overdue-reminders.json", "error-workflow.json"];

  test("hold no secret value, only credential references", () => {
    for (const file of files) {
      const text = readFileSync(`n8n/workflows/${file}`, "utf8");
      expect(text, file).not.toContain(SECRET);
      expect(text, file).not.toMatch(/[0-9a-f]{64}/);
    }
  });

  test("Workflows A and B name the error workflow, and it is the one in the repository", () => {
    expect(load("workflow-a-request-notifications.json").settings.errorWorkflow).toBe("lendloopErrorFlow1");
    expect(workflowB.settings.errorWorkflow).toBe("lendloopErrorFlow1");
    const raw = JSON.parse(readFileSync("n8n/workflows/error-workflow.json", "utf8")) as { id: string }[];
    expect(raw[0]!.id).toBe("lendloopErrorFlow1");
  });

  test("every HTTP node times out after 5 s and branches on the status code", () => {
    for (const workflow of [workflowB, errorWorkflow]) {
      const nodes = workflow.nodes.filter((node) => node.type === "n8n-nodes-base.httpRequest");
      expect(nodes.length).toBeGreaterThan(0);
      for (const node of nodes) {
        expect(node.parameters.options).toMatchObject({ timeout: 5000, response: { response: { neverError: true } } });
      }
    }
  });

  test("Workflow B runs daily at 07:00 UTC and keeps a manual trigger", () => {
    const schedule = workflowB.nodes.find((node) => node.type === "n8n-nodes-base.scheduleTrigger");
    expect(schedule?.parameters.rule).toEqual({ interval: [{ field: "cronExpression", expression: "0 7 * * *" }] });
    expect(workflowB.nodes.some((node) => node.type === "n8n-nodes-base.manualTrigger")).toBe(true);
    expect(workflowB.nodes.find((node) => node.type === "n8n-nodes-base.splitInBatches")?.parameters.batchSize).toBe(10);
  });

  test("every connection points to a node that exists", () => {
    for (const workflow of [workflowB, errorWorkflow]) {
      const names = new Set(workflow.nodes.map((node) => node.name));
      for (const [from, { main }] of Object.entries(workflow.connections)) {
        expect(names.has(from), from).toBe(true);
        for (const target of main.flat()) expect(names.has(target.node), target.node).toBe(true);
      }
    }
  });
});
