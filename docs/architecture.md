# LendLoop — Architecture

> Status: design for M0. Sections are updated as the implementation lands. Anything not built yet is marked *planned*.

## 1. System overview

```mermaid
flowchart LR
    subgraph Browser
        UI["Next.js App Router UI<br/>ClerkProvider + ConvexProviderWithClerk"]
    end

    subgraph Clerk["Clerk (IdP)"]
        CK["Sessions + JWT<br/>(Convex integration)"]
    end

    subgraph Convex["Convex deployment"]
        Q["Queries / mutations<br/>auth + RBAC + state machine"]
        DB[("Tables<br/>users · tools · loans<br/>automationEvents · notifications<br/>reminders · serviceNonces · workflowFailures")]
        ACT["Internal action<br/>deliverEvent (fetch)"]
        HTTP["httpAction endpoints<br/>/automation/*"]
        CRON["Crons<br/>outbox recovery · nonce cleanup"]
    end

    subgraph Docker["Docker Compose (local)"]
        PX["webhook-only proxy<br/>(/webhook/lendloop/*)"]
        N8N["n8n 3.7.6<br/>Workflow A · Workflow B · Error"]
        RUN["n8n runners 3.7.6<br/>(Code node sandbox)"]
    end

    UI -- "sign-in" --> CK
    UI -- "WebSocket, Clerk JWT" --> Q
    Q <--> DB
    Q -- "scheduler.runAfter" --> ACT
    CRON --> ACT
    ACT -- "signed POST (LENDLOOP_TO_N8N_SECRET)" --> PX --> N8N
    N8N -- "signed POST (N8N_TO_LENDLOOP_SECRET)" --> HTTP
    HTTP --> DB
    N8N <--> RUN
```

### Responsibilities

| Component | Owns | Does **not** own |
|---|---|---|
| Next.js | Rendering, routing, forms, Clerk session cookies (`proxy.ts`), redirecting signed-out users away from app routes (UX only) | Business rules, authorization decisions, persistence |
| Clerk | Sign-in/up, sessions, issuing JWTs for the `convex` application ID | Roles, trust flags (these live in Convex) |
| Convex | Schema, validation, authorization, the loan state machine, availability derivation, the outbox, the signed service endpoints, crons | Rendering |
| n8n | Turning events into notification messages, the daily overdue schedule, retry of its own HTTP calls, error reporting | Recipient selection, business state, deciding whether a loan is overdue (Convex re-validates) |

### Trust boundaries

1. **Browser → Convex.** The browser is untrusted. Every public function validates its arguments and derives the caller from `ctx.auth.getUserIdentity()`.
2. **Convex → n8n.** Calls are authenticated with an HMAC signature made with `LENDLOOP_TO_N8N_SECRET`. The webhook URL is not treated as a secret.
3. **n8n → Convex.** Calls are authenticated with an HMAC signature made with `N8N_TO_LENDLOOP_SECRET`, plus a nonce replay check. These calls are entirely separate from Clerk auth.
4. **Operator → Convex CLI.** Admin bootstrap, seeding and replays run through internal functions with deployment credentials. They are never exposed to browsers.

---

## 2. Repository layout (planned)

```text
app/                    # Next.js routes: (public) landing, (app) tools/listings/requests/incoming/notifications, admin
components/             # UI building blocks (ToolCard, StatusBadge, DateRangeForm, ConfirmDialog, …)
lib/                    # Client-safe pure helpers (date formatting, category labels)
proxy.ts                # clerkMiddleware (Next 16 file name)
convex/
  schema.ts
  auth.config.ts
  convex.config.ts      # typed env declarations
  test.setup.ts         # module map for convex-test (not deployed: two dots in the name)
  users.ts  tools.ts  loans.ts  admin.ts  notifications.ts
  automation.ts         # internal mutations behind the /automation/* endpoints
  outbox.ts             # outbox delivery: deliverEvent action, claim/record, recovery
  http.ts               # httpRouter: /automation/*
  crons.ts              # outbox recovery, nonce cleanup
  seed.ts               # internal seed for fictional data
  lib/
    auth.ts             # requireUser / requireAdmin / ownership helpers
    validators.ts       # shared v.* validators, length bounds, enums
    dates.ts            # UTC date-only helpers (pure)
    loanRules.ts        # transitions, overlap, overdue, availability (pure)
    loanView.ts         # shared loan projection (names, flags, no IDs) and participant reads
    signing.ts          # v1 canonical string + HMAC via Web Crypto (pure, default runtime)
    outboxRules.ts      # backoff, status classification, wire payload for delivery (pure)
    errors.ts           # ConvexError codes + sanitizer
    toolFields.ts       # trim + length bounds for tool text (pure)
n8n/
  workflows/workflow-a-request-notifications.json   # M4.2
  workflows/workflow-b-overdue-reminders.json       # M4.3
  workflows/error-workflow.json                     # M4.3
  check-workflow-a.mjs             # fault-injection check against the real n8n and a fake Convex
  check-workflow-b.mjs             # same, for Workflow B and the error workflow
  runners/n8n-task-runners.json   # allow `crypto` builtin for the Code node
  proxy/Caddyfile                  # webhook-only reverse proxy
  spike/                           # M1.2 proof: raw body + HMAC + container-to-host path
tests/
  unit/                 # dates, signing vectors, loanRules
  convex/               # convex-test: RBAC, state machine, outbox, endpoints
e2e/                    # Playwright specs and support (sign-in helper, env gating)
playwright.config.ts
docs/
docker-compose.yml  .env.example  .github/workflows/ci.yml
```

The signing code lives under `convex/` and runs in the default Convex runtime through Web Crypto (`crypto.subtle`). It is never imported by `app/` or `components/`, so it never reaches the browser bundle.

---

## 3. Data model

All timestamps are `number`s in epoch milliseconds. Dates for loans are `string`s matching `^\d{4}-\d{2}-\d{2}$`, and they are also checked to be real calendar dates.

### `users`

| Field | Type | Notes |
|---|---|---|
| `tokenIdentifier` | string | Taken from the verified identity. Unique (enforced in the upsert mutation) |
| `displayName` | string ≤ 60 | Taken from the identity's `name` / `givenName` and trimmed. Falls back to "Neighbor" |
| `role` | `"user" \| "admin"` | Defaults to `user`. Changed only by an internal function or an admin function |
| `isTrustedLender` | boolean | Defaults to `false`. Admin-only |
| `trustedAt` | number? | |
| `createdAt`, `updatedAt` | number | |

Index: `by_tokenIdentifier`.

### `tools`

| Field | Type | Notes |
|---|---|---|
| `ownerId` | `Id<"users">` | Set from the caller, never from arguments |
| `name` | string 2–80 | |
| `category` | `power_tools \| hand_tools \| garden \| kitchen \| camping \| cleaning \| other` | |
| `condition` | `new \| like_new \| good \| fair \| worn` | |
| `description` | string ≤ 500 | Private to authenticated views |
| `status` | `active \| archived` | Soft delete |
| `archivedAt`, `archivedBy` | number?, `"owner" \| "admin"`? | |
| `createdAt`, `updatedAt` | number | |

Indexes: `by_owner (ownerId)`, `by_status (status)`, `by_status_category (status, category)`.

### `loans`

| Field | Type | Notes |
|---|---|---|
| `toolId`, `borrowerId`, `lenderId` | Ids | `lenderId` is copied from `tool.ownerId` when the loan is created |
| `startDate`, `endDate` | `YYYY-MM-DD` | The end date is inclusive |
| `status` | `pending \| approved \| declined \| returned` | |
| `declineReason` | `"lender" \| "listing_removed"`? | |
| `decidedAt`, `returnedAt` | number? | |
| `createdAt`, `updatedAt` | number | |

Indexes:

- `by_tool_status (toolId, status, startDate)`: conflict checks and availability
- `by_borrower_status (borrowerId, status)`: My requests (the `borrowerId` prefix) and the open-pending-request limit
- `by_lender_status (lenderId, status)`: Incoming requests
- `by_status_endDate (status, endDate)`: overdue retrieval (`status = approved`, `endDate < today`)

### `automationEvents` (transactional outbox, Workflow A)

| Field | Type | Notes |
|---|---|---|
| `eventId` | string | `<type>:<loanId>`. Deterministic and stable across retries |
| `type` | `loan.requested \| loan.approved \| loan.declined \| loan.returned` | |
| `loanId`, `recipientId` | Ids | The recipient is derived on the server from the loan |
| `state` | `pending \| sending \| delivered \| failed` | |
| `attempts` | number | |
| `nextAttemptAt` | number | |
| `leaseExpiresAt` | number? | Set while `sending`, so abandoned claims can be recovered |
| `lastAttemptAt`, `deliveredAt` | number? | |
| `lastError` | `{ code: string, message: string ≤ 200 }`? | Sanitized; never the response body |
| `occurredAt`, `createdAt`, `updatedAt` | number | |

Indexes: `by_eventId`, `by_state_nextAttemptAt (state, nextAttemptAt)`, `by_loan`.

### `notifications` (mock channel)

| Field | Type | Notes |
|---|---|---|
| `idempotencyKey` | string | The `eventId` (Workflow A) or `overdue:<loanId>:<date>` (Workflow B) |
| `kind` | `request_event \| overdue_reminder` | |
| `loanId`, `recipientId` | Ids | The recipient always comes from Convex state, never from n8n |
| `message` | string ≤ 280 | Rendered by n8n from minimal template data. Shown as plain text |
| `channel` | `"mock"` | |
| `occurredAt`, `createdAt` | number | |
| `readAt` | number? | |

Indexes: `by_idempotencyKey`, `by_recipient (recipientId, createdAt)`, `by_loan`.

### `reminders`

`loanId`, `reminderDate (YYYY-MM-DD)`, `idempotencyKey`, `state: "sent"`, `notificationId`, `sentAt`.

Indexes: `by_idempotencyKey`, `by_loan`.

### `serviceNonces`

`nonce`, `expiresAt`. Index `by_nonce`, `by_expiresAt`. A cron (`purge expired service nonces`, every 30 min, 100 rows per run) deletes expired rows.

### `workflowFailures`

`workflowName ≤ 80`, `executionId ≤ 40`, `lastNode ≤ 80`, `message ≤ 200` (sanitized), `occurredAt`. Admin-only view (`admin.listWorkflowFailures`, newest 50, no document ID).

---

## 4. Availability derivation

These are pure functions in `convex/lib/loanRules.ts`, unit-tested and reused by queries and mutations.

```text
today          = UTC date on the server
isOverdue(l)   = l.status = approved ∧ ¬l.returnedAt ∧ l.endDate < today
isCurrent(l)   = l.status = approved ∧ ¬l.returnedAt ∧ l.startDate ≤ today ≤ l.endDate
isUpcoming(l)  = l.status = approved ∧ l.startDate > today
overlaps(a, b) = a.startDate ≤ b.endDate ∧ b.startDate ≤ a.endDate   (inclusive)

toolAvailabilityToday(tool, approvedLoans) =
  overdue (held past due date)  if ∃ overdue loan
  on_loan (until endDate)       if ∃ current loan
  available                     otherwise   (+ nextBookingStart if ∃ upcoming)
```

- `archived` is not an availability state: it is the tool's own `status`, and archived tools never reach these views except for their owner.
- **Loan views** (`loans.listMine`, `listIncoming`, `get`, `admin.listLoans`) share one projection: tool and person names, dates, status, derived `isOverdue`, and `isBorrower`/`isLender` flags. Never a user ID. Participant lists read each status separately (50 each, 100 total), so history cannot hide open requests.
- **Failed events** (`admin.listFailedEvents`, admin only) return `{ eventId, type, attempts, lastAttemptAt, lastError, occurredAt }` for the newest 50 `failed` rows, read through `by_state_nextAttemptAt`. The recipient and loan stay server-side. The event ID is returned because `admin.replayEvent` takes it.
- **Loan events** (`loans.listEvents`) return a loan's outbox rows as `{ type, state, attempts, occurredAt }`, to the two participants and admins only. The recipient, event ID and error details stay server-side.
- **Notification view** (`notifications.listMine`): the caller's own rows, newest first, at most 50, projected to `_id`, kind, message and time. No recipient, loan or idempotency key.
- **Tool views** (`listActive`, `listMine`, `get`) carry `availability: { state, until?, nextBookingStart? }`.
- **Public landing:** the tool is `active` and `available` today, and the projection is `{ name, category }`. No IDs, owners, descriptions or dates.
- **Request form:** `checkAvailability(toolId, start, end)` returns `{ available, blockedRanges: [{start,end}] }`. The blocked ranges carry no borrower identity.
- Every query is bounded (`take(N)` or pagination). This is enough for a demo dataset. The production notes describe moving to a denormalized "current loan" pointer, maintained only inside the same mutations.

---

## 5. Security model

| Concern | Control |
|---|---|
| Authentication | Clerk JWT, verified by Convex (`auth.config.ts`, `applicationID: "convex"`, `CLERK_FRONTEND_API_URL`) |
| Role source | The Convex `users.role` field. Bootstrapped through an internal mutation and the CLI. No public self-promotion path |
| IDOR/BOLA | Every query/mutation taking an `Id` loads the document and checks ownership or participation before returning or changing anything. Projections are explicit, never whole documents |
| Mass assignment | Strict `v.object` argument validators that contain no protected fields. Patches list their fields explicitly |
| State integrity | The transition table lives in one module. Every mutation re-checks guards inside the transaction |
| Service endpoints | HMAC v1 (separate secrets per direction), ±300 s freshness, nonce replay table, 16 KiB body cap, then schema validation. The signature is checked **before** any JSON parsing |
| Timing safety | Convex: `crypto.subtle.verify("HMAC", …)`. n8n: `crypto.timingSafeEqual` in a Code node, with the secret held only in an n8n Crypto credential |
| Data minimization | No emails stored. The public projection is name and category only. Webhook payloads hold an opaque loan reference, the event type, the tool name and the dates. Notification recipients are derived on the server |
| Logging | No user IDs, descriptions or bodies in logs. Errors are reduced to a `{code, message}` from a fixed list, correlated by `eventId` |
| Secrets | `.env.local` (gitignored) for Next. Convex env vars. n8n credentials plus the Compose `.env` (gitignored). Nothing secret uses `NEXT_PUBLIC_*` |
| Browser hardening | `next.config.ts` sends `frame-ancestors 'none'` (and `X-Frame-Options: DENY`), `base-uri 'self'`, `object-src 'none'`, `nosniff`, a strict referrer policy and a `Permissions-Policy` that turns off camera, microphone and location. The values are in `lib/securityHeaders.ts`. `X-Powered-By` is removed. There is no `script-src` yet (see "Security review", `how-it-works.md` §15) |
| Public surface guard | `tests/convex/publicSurface.test.ts` lists every function a browser can call, with the access level reviewed in M5.2. A new public function fails the test until it is reviewed. The same file calls each one signed out, with a token but no `users` row, and as a plain user on `admin.*` |
| Abuse limits (implemented) | Field length bounds, loan length ≤ 30 days, ≤ 10 open pending requests per borrower, one pending request per (borrower, tool), bounded batch sizes, `admin.replayEvent` event ID ≤ 128 characters |
| Abuse limits (production only) | Per-user rate limiting (for example `@convex-dev/rate-limiter`), WAF/edge rate limits on `/automation/*`, alerting |

---

## 6. Local runtime topology

**Chosen (owner decision, 2026-12-30): a local Convex deployment.**

- `npx convex dev --local` runs the backend on the host.
- n8n, in Docker, reaches Convex HTTP actions through `host.docker.internal` (`extra_hosts: host-gateway` on Linux).
- Convex reaches n8n at `http://127.0.0.1:5680/webhook/lendloop/...`, the webhook-only proxy. The editor at `127.0.0.1:5678` is never part of the webhook path.
- No tunnel is needed. The M1.2 spike verified this network path: the Convex backend listens on `0.0.0.0`, so containers reach it.

**Alternative (documented only):** a cloud Convex dev deployment.

- Convex cannot reach `localhost`. An optional `tunnel` Compose profile (Cloudflare quick tunnel) exposes **only** the reverse proxy, which forwards only `/webhook/lendloop/*`.
- The n8n editor stays bound to `127.0.0.1:5678`.
- n8n → Convex uses the deployment's public HTTPS `.convex.site` URL.
