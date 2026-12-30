// Request bodies of the signed n8n → Convex endpoints (contract §3). They are
// parsed by hand so that unknown fields and over-long strings are rejected
// before anything reaches the database. Each parser returns `null` for any
// invalid body, which the HTTP layer turns into a plain 400.

export const MESSAGE_MAX = 500;
const ID_MAX = 128;
const NAME_MAX = 120;
const EXECUTION_ID_MAX = 64;

export type NotificationBody = { eventId: string; message: string };
export type OverdueListBody = { cursor: string | null; limit: number };
export type ReminderBody = { loanRef: string; message: string };
export type FailureBody = { workflowName: string; executionId: string; lastNode: string; message: string };

type Fields = Record<string, unknown>;

// Accepts only a plain JSON object whose keys are exactly `version` plus `keys`.
function exactObject(input: unknown, keys: readonly string[]): Fields | null {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return null;
  }
  const fields = input as Fields;
  const allowed = new Set(["version", ...keys]);
  const names = Object.keys(fields);
  if (names.length !== allowed.size || names.some((name) => !allowed.has(name))) {
    return null;
  }
  return fields.version === 1 ? fields : null;
}

function boundedString(value: unknown, max: number): string | null {
  return typeof value === "string" && value.length >= 1 && value.length <= max ? value : null;
}

export function parseNotificationBody(input: unknown): NotificationBody | null {
  const fields = exactObject(input, ["eventId", "message"]);
  const eventId = fields && boundedString(fields.eventId, ID_MAX);
  const message = fields && boundedString(fields.message, MESSAGE_MAX);
  return eventId && message ? { eventId, message } : null;
}

export function parseOverdueListBody(input: unknown): OverdueListBody | null {
  const fields = exactObject(input, ["cursor", "limit"]);
  if (fields === null) {
    return null;
  }
  const { cursor, limit } = fields;
  if (typeof limit !== "number" || !Number.isInteger(limit) || limit < 1 || limit > 100) {
    return null;
  }
  if (cursor === null) {
    return { cursor: null, limit };
  }
  // Convex cursors are opaque strings. Only their size is bounded here.
  const text = boundedString(cursor, 2048);
  return text ? { cursor: text, limit } : null;
}

export function parseReminderBody(input: unknown): ReminderBody | null {
  const fields = exactObject(input, ["loanRef", "message"]);
  const loanRef = fields && boundedString(fields.loanRef, ID_MAX);
  const message = fields && boundedString(fields.message, MESSAGE_MAX);
  return loanRef && message ? { loanRef, message } : null;
}

export function parseFailureBody(input: unknown): FailureBody | null {
  const fields = exactObject(input, ["workflowName", "executionId", "lastNode", "message"]);
  const workflowName = fields && boundedString(fields.workflowName, NAME_MAX);
  const executionId = fields && boundedString(fields.executionId, EXECUTION_ID_MAX);
  const lastNode = fields && boundedString(fields.lastNode, NAME_MAX);
  const message = fields && boundedString(fields.message, MESSAGE_MAX);
  return workflowName && executionId && lastNode && message ? { workflowName, executionId, lastNode, message } : null;
}
