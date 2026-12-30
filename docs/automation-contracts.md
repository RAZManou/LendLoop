# LendLoop — Automation Contracts (v1)

> Status: the n8n → Convex half (signing library, the four endpoints, nonce purge) is implemented and contract-tested (M4.1). The Convex → n8n half (sender, retry, recovery, replay) and Workflow A are implemented and tested (M4.2). Workflow B and the error workflow are M4.3. Any change to the wire format means a version bump (`v2=`).

## 1. Signing protocol v1

The same algorithm is used in both directions, each with its own secret.

| Direction | Secret (≥ 32 random bytes, hex) | Stored in |
|---|---|---|
| Convex → n8n | `LENDLOOP_TO_N8N_SECRET` | Convex env var · n8n Crypto credential "LendLoop inbound verify" |
| n8n → Convex | `N8N_TO_LENDLOOP_SECRET` | Convex env var · n8n Crypto credential "LendLoop outbound sign" |

### Headers

| Header | Value |
|---|---|
| `X-LendLoop-Timestamp` | Unix time in **seconds**, decimal ASCII |
| `X-LendLoop-Nonce` | 32 lowercase hex characters (128 random bits), new for **every transport attempt** |
| `X-LendLoop-Signature` | `v1=<64 lowercase hex chars>` |
| `Content-Type` | `application/json` |

### Canonical string

Lines are joined with a single `\n` (0x0A), with no trailing newline, and the whole string is UTF-8 encoded:

```text
v1
<METHOD uppercase>
<PATH, exactly as agreed, no host, no query string>
<X-LendLoop-Timestamp>
<X-LendLoop-Nonce>
<lowercase hex SHA-256 of the exact raw body bytes>
```

`signature = hex(HMAC-SHA256(secret_utf8_bytes, canonical_utf8_bytes))`

- The path is the **logical** route, for example `/automation/reminders` or `/webhook/lendloop/request-events`. It is not taken from the URL the receiver sees, which may be rewritten by a proxy or tunnel.
- All service endpoints are `POST` with a JSON body. Read endpoints (overdue list) also take their parameters in the signed body, so no query string needs canonicalizing.
- The body is hashed as **raw bytes before any parsing**. The sender signs exactly the bytes it sends.

### Verification order (receiver)

1. Reject with `413` if `Content-Length` or the actual body is over 16 KiB.
2. Reject with `401` if any header is missing or malformed. The error body is `{"error":"unauthorized"}`, with no detail about which check failed.
3. Reject with `401` if `|now − timestamp| > 300 s`.
4. Recompute the signature and compare it in constant time (`crypto.subtle.verify` in Convex, `crypto.timingSafeEqual` in n8n). Reject with `401` on mismatch.
5. **n8n → Convex only:** insert the nonce into `serviceNonces`, with expiry `timestamp + 600 s`. If it is already present, reject with `401` (replay). This happens in the same mutation as the business write, so that a request that loses a race cannot leave a nonce half-recorded.
6. Parse the JSON and validate the schema (unknown fields rejected). Reject with `400` on failure.
7. Business processing.

**Replay policy, Convex → n8n:** n8n keeps no nonce store. A replay inside the 300 s window only makes n8n repeat the write-back, and that write-back is idempotent on `eventId`: it returns `duplicate` and creates no second notification. A replay outside the window is rejected by the freshness check.

**Retries:** every retry gets a **new nonce, timestamp and signature**, but keeps the **same business `eventId` or idempotency key**.

### Test vectors (fixture secret, not used anywhere else)

The fixtures live in `tests/unit/signing.vectors.json`. Every vector uses a secret made only for tests (for example `test-secret-do-not-use-0000000000`). Cases:

- Valid signature
- Body changed by one byte
- Path changed
- Timestamp 301 s old
- Missing header
- `v0=` prefix
- Uppercase hex
- Replayed nonce

The vectors are generated with `node:crypto`, independently of the Convex code. The same file is checked against the Convex implementation in `tests/unit/signing.test.ts` and, from M4.2, against the n8n Code-node snippet in a Node test.

The fixtures hold more cases than listed above: a signature at exactly 300 s old (accepted), a changed method, a short nonce, and a signature made with another secret.

---

## 2. Convex → n8n: request events (Workflow A)

`POST {N8N_REQUEST_EVENTS_WEBHOOK_URL}`, with logical path `/webhook/lendloop/request-events`.

```json
{
  "version": 1,
  "eventId": "loan.approved:j57a…",
  "type": "loan.approved",
  "occurredAt": "2027-01-04T09:12:44.120Z",
  "loanRef": "j57a…",
  "recipientRef": "k12b…",
  "template": {
    "toolName": "Cordless drill",
    "startDate": "2027-01-10",
    "endDate": "2027-01-12",
    "reason": null
  }
}
```

| `type` | Recipient (derived in Convex) | Trigger |
|---|---|---|
| `loan.requested` | lender | `loans.createRequest` |
| `loan.approved` | borrower | `loans.approve` |
| `loan.declined` | borrower | `loans.decline`, or `admin.removeListing` (`reason: "listing_removed"`) |
| `loan.returned` | borrower | `loans.confirmReturn` |

- `loanRef` and `recipientRef` are opaque Convex IDs. They carry no names or emails.
- n8n never chooses the recipient. On write-back, Convex uses the recipient stored on the event and ignores anything else.

**n8n response:**

| Status | Meaning |
|---|---|
| `200 {"status":"delivered"\|"duplicate"}` | Only **after** the Convex write-back succeeded (durable acknowledgement) |
| `401` | Bad signature, stale timestamp or missing header (one answer for all three) |
| `413` | Body over 16 KiB |
| `400` | Bad schema |
| `422 {"error":"writeback_rejected"}` | The write-back got a non-retryable answer from Convex (for example `404 unknown_event`). Retrying cannot help, so Convex marks the event `failed` |
| `503 {"error":"writeback_unavailable"}` | The write-back still failed after n8n's own 3 retries. Convex retries the event later |
| `5xx` or timeout | Temporary failure |

---

## 3. n8n → Convex endpoints

Base URL: the Convex HTTP actions URL (`https://<deployment>.convex.site`, or the local equivalent).

### 3.1 `POST /automation/notifications`: mock notification write-back (Workflow A)

```json
{ "version": 1, "eventId": "loan.approved:j57a…", "message": "Your request for Cordless drill (2027-01-10 → 2027-01-12) was approved." }
```

The handler runs **one mutation**, which:

1. Records the nonce.
2. Loads the event by `eventId`, or returns `404` with `unknown_event`.
3. If a notification with `idempotencyKey = eventId` already exists, returns `200 {"status":"duplicate","notificationId":…}`.
4. Otherwise inserts the notification (recipient taken from the event), sets the event `state = delivered` and `deliveredAt`, and returns `200 {"status":"delivered","notificationId":…}`.

Out-of-order delivery is safe:

- Each event is immutable and independent, so it is recorded on its own.
- The UI sorts notifications by the event's `occurredAt` and shows the loan's **current** status next to them. A late "request received" therefore never looks like the current state.

### 3.2 `POST /automation/overdue/list`: overdue fetch (Workflow B)

```json
{ "version": 1, "cursor": null, "limit": 50 }
```

- `limit` must be between 1 and 100.
- `today` is always computed on the server, in UTC.

Response:

```json
{
  "asOf": "2027-01-15",
  "items": [ { "loanRef": "j57a…", "toolName": "Cordless drill", "endDate": "2027-01-12", "daysOverdue": 3 } ],
  "nextCursor": "…" 
}
```

- Each item has only these fields. There are no names or descriptions; the recipient is resolved by Convex at write-back.
- The endpoint is paginated through the `by_status_endDate` index.

### 3.3 `POST /automation/reminders`: reminder write-back (Workflow B)

```json
{ "version": 1, "loanRef": "j57a…", "message": "Reminder: Cordless drill was due back on 2027-01-12." }
```

The handler runs **one mutation**, which:

1. Records the nonce.
2. Computes `today` (UTC) and `key = overdue:<loanId>:<today>`.
3. **Re-checks** that the loan exists, is `approved`, has no `returnedAt`, and has `endDate < today`. If not, it returns `200 {"status":"skipped","reason":"not_overdue"}`. This covers a return that lands between the fetch and the write-back.
4. If a reminder with that key exists, returns `200 {"status":"duplicate"}`.
5. Otherwise inserts the reminder and the notification (recipient = borrower) atomically and returns `200 {"status":"recorded"}`.

Convex mutations are serializable, so a concurrent `confirmReturn` either commits first (giving `skipped`) or after (the reminder is recorded for a loan that was overdue at that moment). Neither order corrupts state.

### 3.x Behaviour shared by all four endpoints (as implemented)

- Only `POST` is routed. Any other method gets Convex's own `404`.
- The route path is fixed in the code and is the path that gets signed.
- `413 {"error":"payload_too_large"}`: the body is over 16 KiB. This is checked first, and the body is read in chunks, so the cap holds even when `Content-Length` is missing or false.
- `401 {"error":"unauthorized"}`: every authentication failure, **including** a replayed nonce and a missing `N8N_TO_LENDLOOP_SECRET` (fail closed).
- `400 {"error":"invalid_request"}`: signed, but the body is not valid UTF-8 JSON, has an unknown or missing field, or breaks a length bound (`message` ≤ 500, names ≤ 120, IDs ≤ 128).
- The nonce expires `timestamp + 600 s` after the request. A cron (`purge expired service nonces`, every 30 min) deletes expired rows, 100 per run.
- `/automation/overdue/list` has no business write, so it records its nonce in its own mutation. A cursor Convex did not issue gives `400`.
- `/automation/reminders` answers `skipped` (not an error) for an unknown or malformed `loanRef`, so a bad reference cannot be told apart from a loan that is no longer overdue.
- `/automation/notifications` answers `404 {"error":"unknown_event"}` and keeps no nonce for an event that does not exist.

### 3.4 `POST /automation/workflow-failures`: error workflow report

```json
{ "version": 1, "workflowName": "LendLoop – Request notifications", "executionId": "1234", "lastNode": "Write back", "message": "HTTP 503" }
```

- Each field is length-bounded and stored in `workflowFailures` for the admin view.
- n8n's Error Trigger output goes through a sanitizer first, which keeps only these fields. Stack traces and payloads are dropped.

---

## 4. Outbox delivery, retry and recovery (Convex side)

```mermaid
stateDiagram-v2
    [*] --> pending: written in the same mutation as the loan change
    pending --> sending: claim (lease 60 s, attempts+1)
    sending --> delivered: n8n write-back mutation (authoritative)
    sending --> pending: retryable failure → nextAttemptAt = now + backoff
    sending --> failed: non-retryable (4xx except 408/429) or attempts = 5
    sending --> pending: lease expired (recovery cron)
    failed --> pending: admin replay (same eventId, attempts reset)
    delivered --> [*]
```

1. **Atomic enqueue.** `loans.*` mutations and `admin.removeListing` insert the `automationEvents` row and call `ctx.scheduler.runAfter(0, internal.outbox.deliverEvent, { eventId })` inside the same transaction (`insertOutboxEvent`). If the mutation fails, nothing is enqueued.
2. **Claim.** `deliverEvent` (internal action) first checks that `N8N_REQUEST_EVENTS_WEBHOOK_URL` and `LENDLOOP_TO_N8N_SECRET` are set. If not, it logs one line and stops **without claiming**, so the row stays `pending` and is delivered once n8n is configured. Then it runs `claimEvent` (internal mutation). The claim succeeds only if the state is `pending` and `nextAttemptAt ≤ now`, so two runs for the same event cannot both send. It sets `sending`, `leaseExpiresAt = now + 60 s` and `attempts += 1`, and returns the wire body of §2.
3. **Send.** The action signs and `fetch`es with a 40 s `AbortController` timeout and `redirect: "manual"`, so a redirect cannot carry the signed body elsewhere. The timeout is above n8n's own worst case for Workflow A (4 write-back tries of 5 s plus 2 + 4 + 8 s of waiting = 34 s), so a slow-but-working run is not cut off. Only the status code is read, never the response body.
4. **Outcome.** The action calls the `recordAttempt` internal mutation:
   - **2xx:** the n8n write-back has already set the event to `delivered` in its own mutation, so this is a no-op. If the event is somehow not `delivered`, n8n has broken the protocol, and the attempt is treated as retryable. The retry is harmless: the write-back answers `duplicate`.
   - **Retryable** (network error, timeout, 408, 429, 5xx): `pending`, with `nextAttemptAt = now + 30 s × 4^(attempts−1) ± 20 %`. Another run is scheduled.
   - **Non-retryable** (any other status: 400, 401, 403, 404, 413, 422, and 3xx since redirects are not followed): `failed`, with a sanitized `lastError`. Retryable failures also end in `failed` once `attempts = 5`.
   - `lastError` holds a short code (`http_503`, `timeout`, `network`, `ack_missing`, `lease_expired`, `data_missing`) and a fixed sentence for it. It never holds a response body.
5. **Recovery cron** (every 5 min):
   - Events in `sending` whose lease has expired go back to `pending`.
   - Events in `pending` whose `nextAttemptAt` is in the past get a new `deliverEvent` job. The cron does not check whether a job already exists: only one run can claim the event, so a duplicate job is harmless.
   - An expired lease on the last allowed attempt makes the event `failed` (`lease_expired`) instead of looping.
   - Work is bounded to 50 events per run, for each of the two steps.
   - This covers action crashes and lost scheduler jobs. Scheduled **actions** run at most once, so recovery is what keeps the outbox durable.
6. **Replay.** `admin.replayEvent(eventId)` (admin only) resets a `failed` event to `pending` with `attempts = 0`, clears `lastError` and schedules a delivery. The `eventId` stays the same, so the write-back stays idempotent. Any other state answers `CONFLICT`.

**Delivery semantics:** recording is **exactly-once per idempotency key**, guaranteed by the unique-key check inside one serializable mutation. HTTP transport is **at-least-once**. With a real external provider (email or Slack), the notification would be sent outside the mutation, so delivery could only be at-least-once, unless the provider accepts an idempotency key. The README explains this distinction, and the claim is not overstated.

---

## 5. n8n-side reliability

- **HTTP Request nodes:** timeout 5000 ms, with **Never Error** on so the workflow branches on the status code.
  - `2xx` continues.
  - `408`, `429` and `5xx`, and network errors, are retried up to 3 times with a 2 s → 4 s → 8 s wait.
  - Any other `4xx` goes to **Stop and Error** straight away (non-retryable), which fires the error workflow.
- **Workflow A** (`n8n/workflows/workflow-a-request-notifications.json`) answers the Convex webhook through **Respond to Webhook** only after the write-back returned 2xx. When the retries are used up it answers `503`, so Convex retries the event. When Convex rejects the write-back (non-retryable) it answers `422`, so Convex fails the event at once. Both then run a **Stop and Error** node, which is what fires the error workflow (M4.3).
  - Every write-back attempt, including each retry, goes back through the signing nodes, so it has a new nonce, timestamp and signature, and the same `eventId`.
  - A 2xx whose body is not `delivered` or `duplicate` is treated as non-retryable, not as success.
- **Workflow B** runs on a Schedule Trigger at **07:00 UTC daily** (`GENERIC_TIMEZONE=UTC`, and the workflow timezone is also set to UTC). It also has a **Manual Trigger** branch for testing on demand, and processes items in batches of 10.
- **Error workflow:**
  - It uses an Error Trigger, then a sanitize Code node, then a signed POST to `/automation/workflow-failures`.
  - It is linked in each workflow's **Settings → Error workflow** after import. The README documents this, because the association may not survive import.
  - n8n does not fire the Error Trigger for manual executions. Failure handling is therefore shown through the **production** webhook and schedule paths, with Convex dev-only fault injection (`LENDLOOP_FAULT_INJECTION=notifications:503:2`), which is off by default and refused when unset.
- **Secrets** live only in n8n Crypto credentials. Exported JSON contains credential **references** (names or IDs) and no secret values; a CI check enforces this.
