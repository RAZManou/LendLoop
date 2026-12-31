# LendLoop — Implementation Plan

> Status: **approved by the owner on 2026-12-30.**
> Live progress is tracked in [`progress.md`](./progress.md). This file changes only when scope, decisions or assumptions change.

Related documents:

- [`architecture.md`](./architecture.md) — components, data model, state machine, availability rules, security model.
- [`automation-contracts.md`](./automation-contracts.md) — signing protocol v1, endpoint/event contracts, idempotency, retry and recovery.

---

## 1. Scope

LendLoop is a fictional neighborhood tool-lending platform. People list tools, borrow tools for a date range, and lenders approve or decline requests and confirm returns. n8n sends mock notifications and daily overdue reminders. The app uses fictional demo data only.

### 1.1 Mandatory (from the assignment)

| # | Requirement |
|---|---|
| R1 | Public landing page: name, tagline, sign-in CTA, read-only list of available tools (**name + category only**) from a dedicated public Convex query |
| R2 | Clerk authentication; Convex verifies the Clerk JWT through the official integration |
| R3 | Authenticated users: create / edit / archive own listings; browse active tools with availability and a category filter |
| R4 | Borrow requests for a date range; lender approves or declines; lender confirms return |
| R5 | Views: **All tools**, **My listings**, **My requests**, **Incoming requests** |
| R6 | Trusted-lender badge visible in authenticated views |
| R7 | Admin: remove any listing (integrity rules apply), view all loans, mark/revoke Trusted Lender |
| R8 | All authorization enforced in Convex functions (RBAC, ownership, state transitions) |
| R9 | n8n Workflow A: request notifications (created → lender; approved/declined/returned → borrower) |
| R10 | n8n Workflow B: daily overdue reminders, one per loan per UTC day, idempotent |
| R11 | n8n error workflow, plus observable failures, retries and replay |
| R12 | Versioned HMAC-SHA256 signing in both directions, with separate secrets |
| R13 | Exported workflow JSON without credentials or secrets |
| R14 | README: setup (including Docker/n8n), env vars, architecture, security and data-minimization decisions, production notes |
| R15 | Tests: Convex authorization/state tests, signing/date unit tests, Playwright for key flows; CI on GitHub Actions |

### 1.2 Optional (only after the mandatory items work)

| # | Feature | Decision |
|---|---|---|
| O1 | Per-loan automation activity timeline (sent / pending / failed, relative time) | Planned for M5 if time allows |
| O2 | Revoke Trusted Lender | **Included** (one boolean toggle, cheap) |
| O3 | Borrower cancellation of a pending request | **Not included**: it is not required and would add a state |
| O4 | Hosted demo | Not planned; would need your approval |

### 1.3 Explicitly out of scope

Chat, payments, maps, photo upload, ratings, real email/SMS delivery, a second database or ORM, a custom auth service, or a separate API server.

---

## 2. Technology and pinned versions

Versions were checked on 2026-12-29 against npm, Docker Hub and the official docs. They are pinned exactly in M1, and the lockfile is committed.

| Component | Version | Notes |
|---|---|---|
| Node.js | 22 LTS (`>=22.12`) | Pinned in `.nvmrc` and `engines`. Next 16 needs `>=20.9` |
| npm | Bundled with Node 22 | `save-exact=true` in `.npmrc`, and `package-lock.json` is committed (owner uses npm, not pnpm) |
| Next.js (App Router) | 16.5.3 | Uses `proxy.ts` (it replaces `middleware.ts` in Next 16), and ESLint is run directly (not through `next lint`) |
| React / React DOM | 19.3.1 | Within the Clerk peer range `~19.3.0-0` |
| TypeScript | **6.0.3**, strict | Next supports TS 7, but `typescript-eslint` 8.79 needs `typescript <6.1.0`, so 6.0.x is the latest compatible version |
| @clerk/nextjs | 7.15.3 | Uses `SignInButton` and `UserButton`. Signed-in UI is gated with Convex's `<Authenticated>`, which waits until Convex has validated the token |
| convex | 1.52.0 | Uses the official Clerk integration (`ConvexProviderWithClerk`, `auth.config.ts`). The issuer is the `CLERK_FRONTEND_API_URL` env var, declared in `convex/convex.config.ts` |
| Tailwind CSS | 4.3.5 | Native HTML elements plus a few small local components; shadcn/ui is added only if a primitive (such as a dialog) needs it |
| convex-test + @edge-runtime/vm | 0.0.76 / 5.0.0 | Backend tests in the `edge-runtime` environment |
| Vitest | 5.1.2 | Checked in M1.1: works with convex-test 0.0.76 |
| ESLint | 9.39.5 | Not 10.x: `eslint-plugin-react` (used by `eslint-config-next`) supports ESLint up to 9 |
| Playwright | 1.66.1 | E2E smoke tests and key flows |
| n8n | Docker `n8nio/n8n:3.7.6` (current **stable**) | Plus a version-matched `n8nio/runners:3.7.6` sidecar (external task-runner mode, as the docs recommend for 3.x) |

---

## 3. Architecture summary

See [`architecture.md`](./architecture.md) for the diagrams and details.

- **Next.js** handles the UI only. It runs Clerk session handling (`proxy.ts`, `ClerkProvider`) and the Convex React client (`ConvexProviderWithClerk`). It has no API routes for business logic.
- **Convex** is the single source of truth:
  - Schema, queries and mutations hold all business rules and authorization.
  - Internal actions make outbound HTTP calls.
  - `httpAction` endpoints serve n8n.
  - Crons handle outbox recovery and nonce cleanup.
- **Clerk** is the identity provider. Convex reads `ctx.auth.getUserIdentity()` from the verified JWT, and roles live in Convex, never in Clerk metadata trusted by the client.
- **n8n** runs self-hosted in Docker Compose:
  - Workflow A is a signed webhook that verifies the request, then writes a mock notification back to Convex (signed and idempotent).
  - Workflow B is a daily schedule that fetches overdue loans (signed), then writes reminders back (signed and idempotent).
  - An Error Trigger workflow reports sanitized failures to Convex.
- **Mock notification channel:** notifications are durable rows in Convex, written by n8n through a signed endpoint. The write and the event's "delivered" state are committed in one Convex mutation, keyed by a unique idempotency key. Users see them on an in-app **Notifications** page, so no email addresses are stored.

---

## 4. Data model (summary)

Full field lists, validators and indexes are in [`architecture.md` §3](./architecture.md#3-data-model).

| Table | Purpose | Key indexes |
|---|---|---|
| `users` | Links a Clerk `tokenIdentifier` to a display name, `role` (`user`/`admin`) and `isTrustedLender` | `by_tokenIdentifier` |
| `tools` | Listings (soft-archived, never hard-deleted) | `by_owner`, `by_status`, `by_status_category` |
| `loans` | Borrow requests and loans, with UTC date-only `startDate`/`endDate` | `by_tool_status`, `by_borrower_status`, `by_lender_status`, `by_status_endDate` |
| `automationEvents` | Transactional outbox for Workflow A | `by_eventId`, `by_state_nextAttemptAt`, `by_loan` |
| `notifications` | Durable mock notifications (Workflow A and B) | `by_idempotencyKey`, `by_recipient`, `by_loan` |
| `reminders` | Overdue reminders (`overdue:<loanId>:<YYYY-MM-DD>`) | `by_idempotencyKey`, `by_loan` |
| `serviceNonces` | Replay protection for n8n → Convex calls | `by_nonce`, `by_expiresAt` |
| `workflowFailures` | Sanitized n8n error-workflow reports | `by_occurredAt` |

---

## 5. Loan state transitions

```mermaid
stateDiagram-v2
    [*] --> pending: borrower requests (createRequest)
    pending --> approved: lender approves (approve)
    pending --> declined: lender declines (decline) / listing removed by admin
    approved --> returned: lender confirms return (confirmReturn)
    declined --> [*]
    returned --> [*]
```

| Transition | Actor | Guards (all enforced in the Convex mutation) | Outbox event → recipient |
|---|---|---|---|
| → `pending` | Borrower (authenticated) | Tool is `active`. Borrower is not the owner. Dates are valid `YYYY-MM-DD`, with `start ≥ today (UTC)`, `end ≥ start`, length ≤ 30 days and `start ≤ today + 180 days`. No overlap with an **approved** unreturned loan. At most one pending request per (borrower, tool), and at most 10 open pending requests per borrower | `loan.requested` → lender |
| `pending → approved` | Lender only | Loan is `pending`. Tool is `active`. `startDate ≥ today` (stale requests must be declined). No overlapping approved unreturned loan. **No overdue unreturned loan on the tool** | `loan.approved` → borrower |
| `pending → declined` | Lender only (or system, on admin removal) | Loan is `pending` | `loan.declined` → borrower |
| `approved → returned` | Lender only | Loan is `approved`. Can be done on an archived tool (open loans can always be resolved) | `loan.returned` → borrower |

Everything else is rejected with a typed `ConvexError` (`INVALID_TRANSITION`, `FORBIDDEN`, `CONFLICT`, …).

**Overdue is derived, not stored:** `status = approved ∧ returnedAt unset ∧ endDate < todayUTC`. The end date is inclusive, so a loan ending `2027-01-10` becomes overdue on `2027-01-11` (UTC).

**Concurrency:** Convex mutations are serializable transactions with optimistic concurrency control. Two approvals racing on overlapping ranges both read the same `loans` index range. One commits first, and the other is retried automatically. On retry it sees the newly approved loan and fails with `CONFLICT`. Tests run concurrent approvals with `Promise.all`; the residual testing limitation is documented in §9.

---

## 6. Authorization matrix (as implemented)

Every exposed function goes through small helpers in `convex/lib/auth.ts`:

- `requireUser(ctx)` resolves the identity, then the `users` row. It throws `UNAUTHENTICATED` if either is missing.
- `requireAdmin(ctx)` calls `requireUser` and then checks `role === "admin"`.
- `requireToolOwner(ctx, toolId)` and `requireLoanParticipant(ctx, loanId)` check ownership.

| Action | Anonymous | User | Admin | Convex function (planned) |
|---|---|---|---|---|
| Public available tools (name/category only) | ✅ | ✅ | ✅ | `tools.listPublicAvailable` (query) |
| Browse authenticated catalog, filter, availability | ❌ | ✅ | ✅ | `tools.listActive`, `tools.get`, `tools.checkAvailability` |
| Create listing | ❌ | ✅ own identity | ✅ own identity | `tools.create` |
| Edit listing | ❌ | Owner only | Owner only | `tools.update` |
| Remove listing | ❌ | Owner, and only with no pending/approved loans | Any; pending requests auto-declined, approved loans kept | `tools.archive`, `admin.removeListing` |
| Borrow tool | ❌ | For self, not own tool | Same | `loans.createRequest` |
| View personal / incoming loans | ❌ | Borrower or lender only | ✅ (all) | `loans.listMine`, `loans.listIncoming`, `loans.get` |
| Approve / decline | ❌ | Lender only | Lender only | `loans.approve`, `loans.decline` |
| Confirm return | ❌ | Lender only | Lender only | `loans.confirmReturn` |
| View all loans | ❌ | ❌ | ✅ | `admin.listLoans` |
| Mark / revoke Trusted Lender | ❌ | ❌ | ✅ | `admin.setTrustedLender` |
| View failed events and workflow failures | ❌ | ❌ | ✅ | `admin.listFailedEvents`, `admin.listWorkflowFailures` |
| Replay failed automation event | ❌ | ❌ | ✅ | `admin.replayEvent` |
| Internal automation functions | ❌ | ❌ | ❌ (service identity only) | `internal.*` plus HMAC-signed `httpAction`s |
| Grant admin role | ❌ | ❌ | ❌ (CLI only) | `internal.users.bootstrapAdmin` via `npx convex run` |

Rules that apply everywhere:

- Client arguments never include `userId`, `ownerId`, `role`, `lenderId`, `borrowerId` or a recipient; the server derives them.
- Argument validators reject unknown fields, so a client cannot mass-assign protected fields.
- Role and trust fields are writable only by `admin.*` or internal functions.

---

## 7. Integration contracts (summary)

Full specification: [`automation-contracts.md`](./automation-contracts.md).

- **Signing v1:** HMAC-SHA256 with lowercase hex output, sent in `X-LendLoop-Signature: v1=<hex>`.
  - Canonical string: `v1\n<METHOD>\n<PATH>\n<TIMESTAMP>\n<NONCE>\n<sha256hex(raw body bytes)>`.
  - Other headers: `X-LendLoop-Timestamp` (unix seconds, ±300 s) and `X-LendLoop-Nonce` (128-bit random hex).
  - Two secrets, one per direction: `LENDLOOP_TO_N8N_SECRET` and `N8N_TO_LENDLOOP_SECRET`.
- **Convex → n8n:** `POST /webhook/lendloop/request-events` carries one outbox event.
- **n8n → Convex** (all `POST`, JSON, ≤ 16 KiB, signature checked before parsing):
  - `/automation/notifications`
  - `/automation/overdue/list`
  - `/automation/reminders`
  - `/automation/workflow-failures`
- **Idempotency keys:**
  - Workflow A: `eventId = <eventType>:<loanId>`. This is stable because each transition happens at most once per loan.
  - Workflow B: `overdue:<loanId>:<YYYY-MM-DD>`, where Convex computes the date.
- **Retry:**
  - The Convex outbox makes up to 5 attempts, backing off 30 s, 2 min, 8 min and 32 min (±20 % jitter) between them, before reaching the terminal `failed` state, which admins can inspect and replay.
  - A cron recovers events that were leased but abandoned.
  - n8n retries only network errors, 5xx and 429. Other 4xx responses stop immediately and go to the error workflow.

---

## 8. Milestones, acceptance criteria and effort

Effort is the estimated focused developer time for a human, which matches the scale of a take-home assignment. Milestones are split into PR-sized work items (see [`progress.md`](./progress.md)). Each item is proposed (`/mnext`), validated by the owner, built on its own branch, and delivered as a PR that the owner tests and merges (see `AGENTS.md` §3).

| Milestone | Outcome | Completion gate (acceptance) | Est. effort |
|---|---|---|---|
| **M0 — Plan** | This plan, architecture, contracts | Documents reviewed and approved by you | 2 h |
| **M1 — Foundation** | Next.js + TS strict + Tailwind + Clerk + Convex; `users` sync; public landing; n8n Docker Compose; **integration spike** | `pnpm lint`, `pnpm typecheck` and `pnpm test` pass. Sign-in and sign-out work against your Clerk dev instance. The public query returns `{name, category}` only. n8n 3.7.6 starts. The spike confirms that n8n's Raw Body yields the exact bytes, and that a Crypto-node HMAC matches the Convex Web Crypto HMAC | 4 h |
| **M2 — Core domain** | Schema, validators, auth helpers, tools/loans mutations, availability derivation, admin functions, outbox rows written atomically, seed script, admin bootstrap | convex-test suites for RBAC/IDOR, the state machine, date validation, overlap and overdue blocking, concurrent approvals, archive integrity, public projection, and admin vs. user | 7 h |
| **M3 — Product UI** | Landing, All tools (filter, availability), tool detail + request form, My listings, My requests, Incoming, Notifications, Admin | Loading/empty/error/success states, confirmation dialogs, double-submit protection, keyboard/focus, status shown by text and icon (not color alone), mobile layout checked | 7 h |
| **M4 — Automation** | Signing lib, HTTP endpoints, outbox delivery action + retry + recovery cron, Workflow A, Workflow B, error workflow, Compose (n8n + runners + webhook-only proxy + optional tunnel) | Signing test vectors. Tampered, stale, missing and replayed requests rejected in both directions. Duplicate delivery creates no second notification. The same eventId is used on retry. One reminder per loan per day. A loan returned between fetch and write-back is skipped. Workflows imported into a clean n8n 3.7.6 and executed, including fault-injected failure, retry and replay | 9 h |
| **M5 — Quality** | Playwright flows, security review pass, CI, optional activity timeline (O1) | CI green on lint, typecheck, unit/Convex tests and build. Playwright runs locally against dev services. The secret scan of the repo and workflow exports is clean | 5 h |
| **M6 — Delivery** | README, production notes, final verification, demo script, interview Q&A, self-review | Fresh-clone setup reproduced from the README. Verification status reported honestly | 3 h |
| | | **Total** | **≈ 37 h** |

The thin vertical slice comes early: by the end of M2 a minimal page will let a user sign in, list a tool, borrow it and approve the request, with the outbox row visible. M4 connects that row to n8n. The riskiest integration question (raw bytes and HMAC in n8n 3.x) is answered in the **M1 spike**, before the domain work starts.

### 8.1 Acceptance checklist (mapped to the assignment's quality gates)

Ticked in M6.1 from a run on 2026-12-31: `npm test` (506 tests in 23 files), `node n8n/check-workflow-a.mjs` and `node n8n/check-workflow-b.mjs` (all checks passed, against n8n 3.7.6 and a fake Convex), `npm run test:e2e` (18 passed) and `npm run scan:secrets` (no leaks). The UX item is the only one left open.

- [x] **Public data:** anonymous response holds names/categories only (asserted on the exact object shape); private queries reject anonymous callers.
- [x] **Authentication:** signed-in and signed-out UIs work; Convex rejects a missing identity and an identity without a user row.
- [x] **Ownership/RBAC:** a user cannot edit or archive another user's tool, read unrelated loans, approve another lender's request, raise their own role or set the trusted flag.
- [x] **Tool lifecycle:** create, edit, list/filter and archive, with integrity safeguards.
- [x] **Borrowing:** valid request accepted. Invalid, reversed and past dates rejected. Self-borrow blocked. Overlap with an approved loan rejected. Concurrent conflicting approvals result in exactly one approved loan.
- [x] **Loan states:** approve, decline and return work. Invalid or unauthorized transitions are rejected. History is kept.
- [x] **Admin:** can view all loans, remove a listing (pending requests auto-declined, approved loans kept) and toggle trust. Ordinary users cannot.
- [x] **Webhook signing:** valid signature accepted. Missing, invalid, stale, tampered and replayed requests rejected, in both directions.
- [x] **Notifications:** correct recipient for each event type; duplicate write-back returns the earlier result; retry keeps the same eventId.
- [x] **Overdue:** only overdue loans returned; one reminder per loan per day; duplicate run creates nothing; returned loan skipped (including a return that lands between fetch and write-back).
- [x] **Failure recovery:** a temporary failure retries and recovers; a terminal failure is visible and replayable; the n8n error workflow is shown working.
- [ ] **UX:** mobile layout, keyboard navigation, validation messages, loading/empty/error states. *Checked by hand in M3.3, and the browser tests cover the skip link and the sign-in gates. Re-checked in M7.3: mobile width on every signed-in screen, tab order and focus on `/admin`, reduced motion, contrast, and the redesigned loading, empty, error and not-found states. Validation messages were not re-checked: the owner's hand test of the demo script closes this item.*
- [x] **Secrets:** no secrets in Git, fixtures, workflow exports or logs; `.env.example` holds placeholders only.

---

## 9. Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| n8n Webhook "Raw Body" may not keep exact bytes, or may put them under an undocumented binary property | HMAC verification fails, or ends up verifying re-serialized JSON | **M1 spike** with fixed vectors. **Result (M1.2): raw bytes are exact and the Crypto-node HMAC matches Web Crypto**, so no fallback is needed. See `how-it-works.md` §14 |
| The Crypto node takes its HMAC secret only from a **Crypto credential** (docs). A constant-time compare needs the `crypto` built-in in the Code node, which is blocked by default | Verification is not timing-safe, or the secret leaks into node parameters | Secrets stay in two n8n Crypto credentials. The compare uses `crypto.timingSafeEqual` in a Code node, allowed through runner `env-overrides` (`NODE_FUNCTION_ALLOW_BUILTIN=crypto`) in **external** runner mode. `$env` access stays blocked |
| A hosted Convex dev deployment cannot reach `localhost:5678` | Workflow A cannot be delivered | **Chosen:** a **local Convex deployment** (`npx convex dev --local`), with n8n reaching the host through `host.docker.internal`. The alternative, documented only, is a cloud dev deployment plus a Cloudflare quick tunnel that points at a **webhook-only reverse proxy**, so the n8n editor is never exposed |
| On Linux, a backend bound to `127.0.0.1` is not reachable from containers through `host.docker.internal` | n8n → Convex write-back fails locally | **Verified in M1.2:** the Convex local backend listens on `0.0.0.0`, so containers reach it through `host.docker.internal`. A server bound only to `127.0.0.1` is not reachable. No fallback is needed. See `how-it-works.md` §14 |
| `$env` is blocked in n8n expressions, so the Convex base URL cannot come from env | The workflow needs config after import | A single "Config" Set node holds the **non-secret** Convex `.site` URL. The README documents editing it after import |
| Error Trigger does not fire for manual executions | Failure handling cannot be shown with "Execute workflow" | Failure is shown through production-style runs (the real webhook for Workflow A, `n8n execute` for Workflow B) against a fake Convex that fails on demand, so Convex carries no failure switch (decided in M4.3) |
| convex-test runs functions without true parallelism | The concurrent-approval test proves the logic, not Convex's own OCC | Tests cover sequential and `Promise.all` interleavings. The README cites Convex's serializable transaction guarantee and states the limitation plainly |
| Playwright with real Clerk sign-in needs a Clerk dev instance (`@clerk/testing` testing tokens) | Authenticated e2e cannot run in CI without secrets | The public-page e2e runs in CI. Authenticated flows are a credential-gated local job (and an optional CI job on non-fork pushes with repo secrets). This is documented, not silently skipped |
| Clock skew between n8n and Convex | Fresh requests rejected | ±300 s window; both containers and hosts on NTP/UTC (`TZ=UTC`, `GENERIC_TIMEZONE=UTC`) |
| Breaking changes in very new majors (Next 16.5, Clerk 7, n8n 3, Vitest 5) | Setup friction | Exact pins, the lockfile, and a compatibility check in M1, falling back to the previous minor or major if needed |

---

## 10. Assumptions (also listed in the README)

1. The lender confirms the physical return. Borrowers see the status. Borrower cancellation is not implemented.
2. Dates are UTC date-only strings (`YYYY-MM-DD`) and the end date is inclusive. "Today" is computed on the server in UTC.
3. Pending requests may overlap each other. Approval rejects overlap with any approved, unreturned loan, and is blocked while the tool has an overdue unreturned loan. Future approved bookings stay visible and are never silently cancelled.
4. Availability is **derived** from loans:
   - "On loan" means an approved, unreturned loan that covers today, or an overdue one.
   - An upcoming booking does not make a tool unavailable today.
5. Owners can archive a listing only when it has no pending or approved loans. Archived listings disappear from browsing, but loan history keeps pointing at them.
6. When an admin removes a listing, the tool is archived (`archivedBy: "admin"`). Every **pending** request is auto-declined with reason `listing_removed`, and the borrower is notified. **Approved** loans stay, so the lender can still confirm the return. No history is erased.
7. Admins have no implicit power to approve, decline, return or edit on behalf of other users.
8. Only a display name (taken from the Clerk identity at first sign-in, ≤ 60 chars) is stored. No email addresses. Notifications are in-app mock records.
9. Admin bootstrap runs through an **internal** mutation from the Convex CLI (`npx convex run users:bootstrapAdmin '{"clerkUserId":"user_…"}'`). There is no public path to promote yourself.

---

## 11. Owner decisions (2026-12-30)

1. Plan approved.
2. Clerk: the owner creates a development application. Step-by-step instructions are in [`progress.md`](./progress.md#owner-setup-checklist). Keys go into `.env.local` only and are never shared in chat.
3. Convex: **local deployment**.
4. Docker images `n8nio/n8n:3.7.6` and `n8nio/runners:3.7.6` approved.

---

## 12. Progress

Moved to [`progress.md`](./progress.md).
