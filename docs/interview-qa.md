# Interview Q&A

Likely questions, with short answers and the place in the code to open. For the long version of each topic, read [how it works](how-it-works.md). The section numbers below point there.

## Architecture and scope

**Why these four tools, and what does each one own?**
Next.js shows the UI. Clerk says who the user is. Convex stores the data and makes every decision. n8n turns events into messages. Only Convex changes business state, and it checks every request, so a bug or a compromise in n8n or in the browser cannot approve a loan. (how-it-works §1–2)

**Why Convex for the business logic and not n8n?**
Rules like "no double booking" need a transaction. Convex mutations are serializable, and n8n has no equivalent. n8n stays a thin layer that reads an event and writes back a notification. If n8n is down, the app still works.

**What did you leave out on purpose?**
Chat, payments, maps, photo upload, ratings, borrower cancellation, rate limiting, real email, and the optional activity timeline. They are listed in the README under "Assumptions" and "Known limitations".

## Authentication and authorization

**Where is authorization enforced?**
In Convex, in every public function. Each one starts with a helper from `convex/lib/auth.ts` (`requireUser`, `requireAdmin`, `requireToolOwner`, `requireLender`), which reads the identity from the verified Clerk token and loads the `users` row. Hiding a button in React is UX, not security. (how-it-works §4–5)

**How do you stop IDOR / BOLA?**
No function trusts an ID alone. A function that takes a loan or tool ID loads the document, then checks that the caller is the owner, the borrower or an admin, before returning or changing anything. Queries return explicit projections (`convex/lib/loanView.ts`), never raw documents. `tests/convex/loans.test.ts`, `tools.test.ts` and `admin.test.ts` try the wrong user on each function.

**How do you stop mass assignment and self-promotion to admin?**
Argument validators (`v.object`) contain no `role` or ownership field, and updates patch named fields. The only way to become admin is the internal mutation `users.bootstrapAdmin`, run from the CLI. There is no public path.

**How do you know you did not forget a check on a new function?**
`tests/convex/publicSurface.test.ts` lists every public function with its reviewed access level. A new public function fails `npm test` until someone reviews it. The same file calls each one signed out, with a token and no `users` row, and as a plain user for `admin.*`.

**Why does `proxy.ts` not protect any route?**
By design. The pages are client-rendered, and Convex refuses the data, so a signed-out visitor sees only "Sign in to see this page". Protecting routes in the proxy would add a second source of truth for access.

## Loans and concurrency

**How do you prevent a double booking?**
Requests may overlap. At approval, `loans.approve` reads the tool's approved, unreturned loans (index `by_tool_status`) and refuses an overlap (`a.start ≤ b.end AND b.start ≤ a.end`) and a tool that is overdue. Two approvals at the same moment: Convex re-runs the second mutation because its read set changed, and it then fails with `CONFLICT`. Exactly one wins, with no locks. (how-it-works §8; `convex/lib/loanRules.ts`, `tests/convex/loans.test.ts`)

**Is that really tested for concurrency?**
Partly. `convex-test` runs functions without true parallelism, so the tests cover sequential and `Promise.all` interleavings and prove the logic. The guarantee under real contention comes from Convex's own serializable transactions, which I rely on and cite, but did not test myself. The README and the plan say so.

**Why is availability not a stored field?**
A stored `isAvailable` can disagree with the loans. It is derived from them every time (an approved, unreturned loan that covers today, or an overdue one), so there is one source of truth.

**Why UTC date-only strings?**
A loan is a range of days, not of instants. `YYYY-MM-DD` strings compare correctly as text and avoid time-zone surprises. "Today" is computed on the server, never taken from the browser.

## Automation

**What is the outbox, and why not call n8n from the mutation?**
A mutation cannot call an external service reliably: if the call succeeded and the transaction failed, or the reverse, they disagree. So the mutation writes the loan and an `automationEvents` row in the **same transaction**, and an action delivers the row afterwards. Either both exist or neither does. (how-it-works §9; `convex/lib/outbox.ts`, `convex/outbox.ts`)

**What if n8n is down?**
The row goes back to `pending` with a backoff (30 s, 2 min, 8 min, 32 min) and the **same event ID**. After five attempts it becomes `failed` and shows in the admin **Automation** block, where **Replay** puts it back to `pending`. A recovery cron every 5 minutes frees rows stuck in `sending` when an action crashed mid-send. (`convex/lib/outboxRules.ts`, `convex/crons.ts`)

**How do you avoid sending the same notification twice?**
Delivery is at-least-once, so the receiver must be idempotent. The write-back carries the event ID, and Convex records the notification in one mutation that first checks the key. A repeat returns the earlier result and writes nothing. Workflow B does the same with the key `overdue:<loanId>:<day>`.

**Why not retry a 401 or a 400?**
Retrying would give the same answer. It becomes `failed` at once, with a sanitized error, and an admin sees it.

**How are the requests between Convex and n8n protected?**
HMAC v1 (`convex/lib/signing.ts`, `docs/automation-contracts.md`). The signed string holds the version, timestamp, nonce, method, path and a SHA-256 of the body. Separate secrets per direction. Requests older than 300 s are rejected, a nonce table rejects replays, the body is capped at 16 KiB, and the signature is checked **before** the JSON is parsed. The check is constant-time (`crypto.subtle.verify`). Every failure answers the same 401. A missing secret also gives 401, so it fails closed. (how-it-works §10; `tests/unit/signing.test.ts`, `signing.vectors.json`)

**Why does n8n see the raw body bytes correctly? That is a known trap.**
The M1.2 spike proved it: with n8n's Raw Body option, the bytes are exact, and the Crypto-node HMAC equals the Web Crypto HMAC in Convex. The spike is `node n8n/spike/run-spike.mjs`. (how-it-works §14)

**What does the error workflow do, and what are its limits?**
Any failed run of Workflow A or B triggers it. It keeps four short fields (workflow name, execution ID, last node, a message with links masked), signs them and posts them to `/automation/workflow-failures`. They show in the admin screen. It is only run when published, so `scripts/setup-n8n.mjs` publishes it. n8n does not fire it for manual editor runs, so I proved it with production-style runs against a fake Convex that fails on demand. If the error workflow itself fails, it stops: there is no third level.

**One loan fails in the daily reminders: do the others still get theirs?**
Yes. The failed loan is retried alone (2 s, 4 s, 8 s). If it still fails, the run ends with one error at the end, so the error workflow fires once per run, not once per loan.

**How do you show the failure handling works?**
`node n8n/check-workflow-a.mjs` and `node n8n/check-workflow-b.mjs` import the workflows into n8n and run them against a fake Convex that answers 503, 400 or 401 or drops the connection. They check the retries, the nonces, the event ID and the failure report.

## Security and privacy

**What do you store about a person?**
A display name (≤ 60 characters). No email, no phone. Notifications are in-app mock records. A real channel would need a contact that the user agreed to share.

**Where are the secrets, and what stops them from reaching a public repo?**
Gitignored env files, Convex env vars and n8n credentials. Nothing secret uses `NEXT_PUBLIC_*`. Exported workflows hold credential references, not values. CI runs gitleaks over the whole Git history and the exports (`npm run scan:secrets`).

**What did the security review change?**
Security headers (no framing, `nosniff`, referrer and permissions policies) and a bound on `admin.replayEvent`'s event ID, plus the public-surface guard test. (how-it-works §15, "Security review")

**What is still weak?**
No `script-src` in the CSP (it needs nonces and tuning with Clerk), no rate limiting (one user can create many tools), and `npm audit` shows four `ws` denial-of-service advisories through `convex`. The suggested fix is a downgrade of `convex`, so I did not apply it inside a feature PR. I would handle it as its own change.

## Testing and delivery

**What tests exist, and what do they not cover?**
Unit tests (dates, signing vectors, loan rules, workflow Code nodes), `convex-test` suites (roles, IDOR, state machine, overlap, outbox, endpoints, public surface) and Playwright. CI runs lint, typecheck, tests and build, and the public browser tests. The authenticated browser flows need real Clerk keys, so they run locally only. The unit and Convex tests do not prove real concurrency, or the real n8n, which the check scripts cover.

**Why a pull request per work item?**
Each item is small enough to review, and `docs/progress.md` is updated in the last commit of the PR, so merging is what marks it done. The agent never merges or pushes to `main` (AGENTS.md §3).

## Production

**What would you do before real users?**
See the README, "Production notes": a production Convex deployment and Clerk instance, a public HTTPS proxy in front of n8n that forwards only `POST /webhook/lendloop/*`, new secrets with a rotation routine, rate limits and a `script-src` with nonces, a real notification channel with consent, backups of the n8n volume and its encryption key, and alerting on the admin **Automation** block.
