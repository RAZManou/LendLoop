# LendLoop

**Borrow what you need. Lend what you don’t.**

LendLoop is a fictional neighborhood tool-lending platform, built as a full-stack take-home assignment with Next.js, Clerk, Convex and n8n.

## What it does

- **Visitors** see which tools are available (name and category only).
- **Signed-in users** list tools, request a loan for a date range, and approve, decline or close loans on their own tools. They get in-app notifications.
- **Admins** remove listings, see every loan, mark trusted lenders, and see failed automation events with a **Replay** button.
- **Automation (n8n):** each loan change sends a signed event to Workflow A, which writes a mock notification back. Workflow B runs daily and reminds borrowers of overdue loans. An error workflow reports failed runs to the admin screen.

## How it fits together

```text
Browser (Next.js) ── sign in ──▶ Clerk
        │ queries and mutations + JWT
        ▼
     Convex  ── signed webhook (HMAC v1) ──▶ n8n (Workflow A, Workflow B, error workflow)
  (data + every   ◀── signed write-back ──────┘
   business rule)
```

Convex is the only place where decisions are made and data is stored. Next.js shows things, Clerk says who you are, and n8n turns events into messages. [How it works](docs/how-it-works.md) tells the full story.

## Documentation

- [How it works](docs/how-it-works.md): a detailed, guided explanation of how everything connects
- [Demo script](docs/demo-script.md): a 15-minute walkthrough of the whole product, failure and replay included
- [Interview Q&A](docs/interview-qa.md): likely questions, with short answers and the code they point to
- [Architecture](docs/architecture.md): components, data model, availability rules, security model
- [Automation contracts](docs/automation-contracts.md): HMAC signing v1, endpoints, idempotency, retry and recovery
- [Implementation plan](docs/implementation-plan.md): scope, milestones, authorization matrix, acceptance checklist, risks
- [Progress](docs/progress.md): work items, status, PRs, owner setup checklist
- [AGENTS.md](AGENTS.md): working agreement for AI coding agents (`/mnext`, branch, PR)

## Local setup

Requirements: Node.js 22 (`>=22.12`, see `.nvmrc`) and npm. A Clerk account (free) with a development application that has the Convex integration activated (Clerk dashboard → `apps/setup/convex`).

1. Install the exact pinned dependencies:
   ```sh
   npm ci
   ```
2. Create the local Convex deployment. On the first run, choose **Start without an account (run Convex locally)**. It writes `CONVEX_DEPLOYMENT`, `NEXT_PUBLIC_CONVEX_URL` and `NEXT_PUBLIC_CONVEX_SITE_URL` to `.env.local`. Stop it with `Ctrl+C` once it says the functions are ready (or once it complains about `CLERK_FRONTEND_API_URL`, which step 4 sets).
   ```sh
   npx convex dev
   ```
3. Add the Clerk keys to `.env.local` (gitignored). `.env.example` lists every variable:
   ```sh
   NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
   CLERK_SECRET_KEY=sk_test_...
   ```
4. Give Convex its own variables. Convex functions do not read `.env.local`, so they live in a separate gitignored file, `.env.convex`, which one command loads into the deployment. Use your Clerk **Frontend API URL**, which looks like `https://<words>-<nn>.clerk.accounts.dev`. The signing secret is generated for you:
   ```sh
   printf 'CLERK_FRONTEND_API_URL=%s\nN8N_TO_LENDLOOP_SECRET=%s\n' "https://<words>-<nn>.clerk.accounts.dev" "$(openssl rand -hex 32)" > .env.convex
   npm run setup:convex-env
   ```
   `.env.convex.example` shows the names. Re-run the second command after editing the file.
5. Start everything (local Convex backend and Next.js) and open <http://localhost:3000>:
   ```sh
   npm run dev
   ```
6. Make yourself an admin (optional, needed to try admin features). Sign in once in the browser so your user row exists. Then, with `npm run dev` still running, in another terminal:
   ```sh
   npx convex data users
   npx convex run users:bootstrapAdmin '{"tokenIdentifier":"<tokenIdentifier of your row>"}'
   ```
   There is no button or public function that grants admin, by design.
7. Load the fictional demo data (optional): three neighbors, seven tools and five loans. It is safe to run twice, and it writes no notifications:
   ```sh
   npx convex run seed:run
   ```

### Try the vertical slice

`/slice` is a deliberately plain page that exercises the whole backend once. It is kept as a developer walkthrough. The real screens start at `/tools`.

1. In the Clerk dashboard, open the `LendLoop` application (Development instance), click **Users** then **Create user**. Create three fictional users with fake `+clerk_test` addresses, for example `lender-demo+clerk_test@example.com`, `borrower-demo+clerk_test@example.com` and `admin-demo+clerk_test@example.com`. In a Development instance, Clerk treats any address containing `+clerk_test` as a test address: it sends no email, and the verification code is always `424242`. A normal address would send the code to a real inbox.
2. With `npm run dev` running, open <http://localhost:3000/slice> and sign in as `lender-demo`. List a tool.
3. Sign out, sign in as `borrower-demo`, and request that tool for future dates. The request appears under "My requests", with an `outbox: loan.requested · pending` row.
4. Sign back in as `lender-demo`. Under "Incoming requests", click **Approve**. A second row, `outbox: loan.approved`, appears. Both stay `pending` unless n8n is set up (next section). With n8n running, they turn `delivered` within seconds and the notification shows on the recipient's Notifications page.
5. Optional: to make `admin-demo` an admin, sign in once as that user, then run step 6 of "Local setup" with its `tokenIdentifier`.

### Automation stack (n8n)

Requires Docker with the Compose plugin. n8n 3.7.6, its Code-node runner and a webhook-only proxy run from `docker-compose.yml`.

1. Create the Compose `.env` with two random secrets. It is gitignored, and `.env.example` shows the names:
   ```sh
   printf 'N8N_ENCRYPTION_KEY=%s\nN8N_RUNNERS_AUTH_TOKEN=%s\n' "$(openssl rand -hex 32)" "$(openssl rand -hex 32)" > .env
   ```
2. Start it, and open the editor at <http://127.0.0.1:5678> (n8n asks you to create a local owner account on first visit, any fictional name and email work):
   ```sh
   docker compose up -d
   ```
3. Give Convex the Convex → n8n secret and the webhook URL. Add both to `.env.convex` (the names are in `.env.convex.example`), then load it:
   ```sh
   printf 'LENDLOOP_TO_N8N_SECRET=%s\nN8N_REQUEST_EVENTS_WEBHOOK_URL=http://127.0.0.1:5680/webhook/lendloop/request-events\n' "$(openssl rand -hex 32)" >> .env.convex
   npm run setup:convex-env
   ```
4. Load the two signing secrets and the three workflows (A, B and the error workflow) into n8n, and publish them. The script reads the secrets from `.env.convex`, so both sides hold the same values, and it restarts n8n (wait about 30 seconds afterwards). Run it again after changing a secret or the workflow file:
   ```sh
   node scripts/setup-n8n.mjs
   ```
   It points n8n at the Convex URL from `NEXT_PUBLIC_CONVEX_SITE_URL` in `.env.local`, using `host.docker.internal` for a local deployment. For another deployment, set `N8N_CONVEX_SITE_URL=https://<name>.convex.site` before the command.
5. Optional checks. The spike checks raw bytes, HMAC and the container → host path. The Workflow A check sends signed, tampered, stale and oversized requests to n8n and makes a fake Convex fail in several ways (503, dropped connection, 404), to prove the retries. The Workflow B check does the same for the overdue run (pagination, batches of 10, per-loan retries, a loan that keeps failing) and shows the error workflow reporting a failed run of A or B. Each restarts n8n twice and puts your Convex URL back at the end. A takes about a minute, B a few minutes:
   ```sh
   node n8n/spike/run-spike.mjs
   node n8n/check-workflow-a.mjs
   node n8n/check-workflow-b.mjs
   ```
6. The error workflow is linked to A and B in the exported files (`settings.errorWorkflow`), and the setup script publishes it, because n8n only runs a published error workflow. If you rebuild the workflows by hand in the editor, set **Settings → Error workflow** on each of them to *LendLoop – Error reporter*.

**Try the delivery by hand.** With `docker compose up -d` and `npm run dev` running, approve a request on `/slice` as the lender. The `loan.approved` row should go from `pending` to `delivered`, and the borrower's Notifications page shows "Your request for … was approved." To see the retry and recovery, stop n8n (`docker compose stop n8n`), approve another request, and watch the row stay `pending`. Start n8n again (`docker compose start n8n`): within the backoff (30 s, then 2 min, 8 min, 32 min) or at the latest the next 5-minute recovery run, it is delivered, and the borrower gets exactly one notification.

**See and replay a failure (admin).** Sign in as an admin and open `/admin`, then the **Automation** block. An outbox event that failed five times is listed under "Failed events" with its error and a **Replay** button, and the reports from the n8n error workflow are listed under "n8n workflow failures". To make an event fail, stop n8n (`docker compose stop n8n`), approve a request and wait for the attempts to run out (about 43 minutes in total, from the 30 s, 2 min, 8 min and 32 min backoff). After `docker compose start n8n`, click **Replay**: the row leaves the list and the borrower gets one notification.

| Address | What | Exposed to |
|---|---|---|
| `127.0.0.1:5678` | n8n editor | This machine only |
| `127.0.0.1:5680` | Proxy: forwards only `POST /webhook/lendloop/*`, everything else is 404 | This machine only |

Stop with `docker compose down`. Add `-v` to also delete the n8n data volume.

### Commands

| Purpose | Command |
|---|---|
| Dev (local Convex + Next) | `npm run dev` |
| Lint | `npm run lint` |
| Type check | `npm run typecheck` |
| Unit + Convex tests | `npm test` |
| Production build | `npm run build` (needs network access: `next/font` downloads the Plus Jakarta Sans files once and serves them from the app) |
| Secret scan of the Git history | `npm run scan:secrets` |
| Browser tests (Playwright) | `npm run test:e2e` (see "End-to-end tests") |

### Environment variables

| Name | Where | Secret? |
|---|---|---|
| `CONVEX_DEPLOYMENT`, `NEXT_PUBLIC_CONVEX_URL`, `NEXT_PUBLIC_CONVEX_SITE_URL` | `.env.local`, written by `npx convex dev` | No |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | `.env.local` | No (public by design) |
| `CLERK_SECRET_KEY` | `.env.local` | **Yes** |
| `E2E_LENDER_EMAIL`, `E2E_BORROWER_EMAIL`, `E2E_ADMIN_EMAIL` | `.env.local`, only for the authenticated browser tests | No (fictional demo users) |
| `E2E_PORT` | Optional shell variable for `npm run test:e2e` (default 3000) | No |
| `CLERK_FRONTEND_API_URL` | `.env.convex`, loaded into Convex by `npm run setup:convex-env` | No |
| `N8N_ENCRYPTION_KEY`, `N8N_RUNNERS_AUTH_TOKEN` | `.env` for Docker Compose | **Yes** |
| `N8N_TO_LENDLOOP_SECRET` | `.env.convex`, loaded into Convex by `npm run setup:convex-env`, and into n8n by `node scripts/setup-n8n.mjs` | **Yes** |
| `LENDLOOP_TO_N8N_SECRET` | Same two places | **Yes** |
| `N8N_REQUEST_EVENTS_WEBHOOK_URL` | `.env.convex` | No |
| `N8N_CONVEX_SITE_URL` | Optional shell variable for `scripts/setup-n8n.mjs` only | No |

Without `N8N_TO_LENDLOOP_SECRET`, every `/automation/*` call answers `401`. Without `LENDLOOP_TO_N8N_SECRET` and `N8N_REQUEST_EVENTS_WEBHOOK_URL`, nothing is sent to n8n: outbox rows stay `pending`, and the rest of the app works. The [demo script](docs/demo-script.md) walks through the whole product.

### End-to-end tests

Playwright drives a real Chromium browser. The tests are in `e2e/`, and they come in two groups.

| Group | Needs | Runs in CI? |
|---|---|---|
| `public.spec.ts`: the landing page, the skip link, no private navigation, the security headers | Nothing | Yes (`e2e-public` job, on a production build with placeholder keys) |
| `signed-out.spec.ts`: every private page asks to sign in | Real Clerk keys in `.env.local` | No |
| `loan-flow.spec.ts` and `admin-access.spec.ts`: list, request, approve, return, archive, and admin access | Real Clerk keys and the three demo users | No |

To run them all:

1. Install the browser once: `npx playwright install chromium`.
2. Start the dev services in another terminal: `npm run dev`. The tests reuse the server on port 3000. Set `E2E_PORT` to use another port, in which case Playwright starts its own server.
3. For the authenticated flows, add the emails of your three Clerk demo users (lender, borrower, admin) to `.env.local`:
   ```sh
   E2E_LENDER_EMAIL=...
   E2E_BORROWER_EMAIL=...
   E2E_ADMIN_EMAIL=...
   ```
   No password is needed. `@clerk/testing` asks Clerk's backend, with `CLERK_SECRET_KEY`, for a one-time sign-in ticket for each email. The demo users must be in your Clerk **development** instance. Never point these tests at a production instance.
4. Run `npm run test:e2e`. A test that cannot run (missing keys or emails) is reported as skipped, never as passed.

The flow creates one tool with a unique `E2E post hole digger …` name, borrows it, then marks the loan returned and archives the tool. If a run stops halfway, that fictional tool stays in your local data.

### Try the signed endpoints

The four `/automation/*` endpoints take signed `POST` requests from n8n. To call them by hand:

1. The secret was written to `.env.convex` in "Local setup", step 4. Put the same value in your shell so the script can sign with it:
   ```sh
   export N8N_TO_LENDLOOP_SECRET="$(grep '^N8N_TO_LENDLOOP_SECRET=' .env.convex | cut -d= -f2)"
   ```
2. Start `npm run dev`. Use the `.convex.site` URL from `NEXT_PUBLIC_CONVEX_SITE_URL` in `.env.local`:
   ```sh
   export CONVEX_SITE_URL=<NEXT_PUBLIC_CONVEX_SITE_URL>
   node scripts/signed-call.mjs /automation/overdue/list '{"version":1,"cursor":null,"limit":10}'
   ```
   Expect `200` and `{"asOf":"…","items":[…],"nextCursor":null}`.
3. Add `--tamper`, `--stale` or `--replay` as a last argument. Expect `401 {"error":"unauthorized"}` (for `--replay`, `200` first and `401` second).

## Security notes

The rules are in [AGENTS.md](AGENTS.md) §4, and the review that checked them is in [how it works](docs/how-it-works.md#security-review-m52). In short:

- **Authorization lives in Convex.** Every public function derives the caller from the Clerk token and checks ownership or role itself. No function takes a user ID, role or recipient from the browser. A guard test (`tests/convex/publicSurface.test.ts`) lists every public function, so a new one fails `npm test` until it is reviewed.
- **Arguments are validated** with `v.*` validators and length bounds, and queries return explicit field projections, never raw documents. The public landing query returns a name and a category only.
- **n8n ↔ Convex is signed.** HMAC v1, one secret per direction, ±300 s freshness, a nonce table against replay, a 16 KiB body cap, and the signature is checked before any JSON is parsed. A missing secret fails closed (`401`). See [automation contracts](docs/automation-contracts.md).
- **Secrets** live only in gitignored files (`.env.local`, `.env.convex`, `.env`), Convex env vars and n8n credentials. Nothing secret uses `NEXT_PUBLIC_*`. The repository is public, and `npm run scan:secrets` scans the whole Git history, workflow exports included.
- **Privacy:** only a display name is stored, no email. Logs hold no user IDs, descriptions or request bodies. All data is fictional.
- **Browser hardening:** security headers (no framing, `nosniff`, referrer and permissions policies, no `X-Powered-By`) are set in `next.config.ts` and checked by a Playwright test.
- **n8n exposure:** the editor and the webhook proxy listen on `127.0.0.1` only, and the proxy forwards nothing but `POST /webhook/lendloop/*`.

## Assumptions

1. The lender confirms the physical return. Borrower cancellation is not implemented.
2. Dates are UTC date-only strings (`YYYY-MM-DD`), and the end date is inclusive. "Today" is computed on the server in UTC.
3. Pending requests may overlap. Approval rejects overlap with an approved, unreturned loan, and is blocked while the tool has an overdue unreturned loan.
4. Availability is derived from loans, never stored. An upcoming booking does not make a tool unavailable today.
5. A listing can be archived only when it has no pending or approved loans. When an admin removes a listing, its pending requests are declined with the reason `listing_removed`, and approved loans stay so the lender can confirm the return.
6. Admins have no implicit power to approve, decline, return or edit on behalf of other users.
7. Notifications are in-app mock records. No email or SMS is sent, because no address is stored.

The full list is in [the implementation plan](docs/implementation-plan.md) §10.

## Known limitations

- **`npm audit` reports four `ws` advisories** (denial of service) through `convex`. The suggested fix is a downgrade of `convex`, so it is not applied. A dependency change is its own work item.
- **No `script-src` in the Content-Security-Policy.** A strict one needs a per-request nonce and tuning against Clerk's scripts.
- **No rate limiting.** Field lengths, loan length, a limit of 10 pending requests per borrower and bounded batches limit abuse, but one user can still create many tools.
- **The authenticated browser tests run locally only**, because they need real Clerk keys. CI runs the public ones.
- **The optional activity timeline (O1) was not built.**
- **The `/slice` page** is a developer walkthrough left in place on purpose.

## Verification status

What was run on 2026-12-31, on the commit that added this section, and what was not.

| Check | Result |
|---|---|
| `npm run lint`, `npm run typecheck` | Passed |
| `npm test` | Passed: 506 tests in 23 files |
| `npm run build` | Passed |
| `npm run scan:secrets` | Passed: 74 commits scanned, no leaks |
| `node n8n/check-workflow-a.mjs` and `node n8n/check-workflow-b.mjs` | Passed (25 and 31 checks) against n8n 3.7.6 and a fake Convex |
| `npm run test:e2e` | Passed: 18 tests, with real Clerk dev keys and the three demo users. This was their first real run |
| Clean clone: `npm ci`, lint, typecheck, tests and build, with placeholder keys | Passed |
| Clean clone: the full setup (Clerk keys, local Convex, n8n) | **Not run.** It needs real Clerk keys. Each step was run on the main checkout while the README was written, but not again in a fresh directory |
| Hand test of the demo script, including the 43-minute terminal failure | **Not run** end to end. The check scripts cover the same failure cases without the wait |
| Design pass (M7.3) | Every screen checked from screenshots at 375 px and 1280 px (no sideways scroll), the tab order and focus rings of `/admin` checked with Playwright, reduced motion checked (transitions drop to 0 s), and the text colors computed against WCAG AA (lowest pair 4.6:1) |

## Production notes

This is a local demo. To run it for real:

- **Convex:** create a cloud production deployment, set the same env vars there with `npx convex env set`, and deploy with `npx convex deploy`. Convex then reaches n8n over the internet, so n8n's webhook proxy needs a public HTTPS address (a reverse proxy with TLS, forwarding only `POST /webhook/lendloop/*`). Put the deployment's `.convex.site` URL in n8n's Config node.
- **Clerk:** create a production instance with its own keys and Frontend API URL. Never run the e2e tests against it.
- **Secrets:** generate new values for both signing secrets and the n8n keys, and rotate them by editing `.env.convex` and re-running `npm run setup:convex-env` and `node scripts/setup-n8n.mjs`. Keep the n8n editor off the internet, or behind SSO and a VPN.
- **n8n:** back up its data volume (it holds the credentials, encrypted with `N8N_ENCRYPTION_KEY`, so back that key up too). Keep the host clock on NTP, because requests older than 300 s are rejected.
- **Abuse limits:** add per-user rate limiting in Convex, edge rate limits on `/automation/*`, and a `script-src` with nonces.
- **Notifications:** swap the mock write-back for a real channel. That needs a contact address the user agreed to share, which this app deliberately does not store today.
- **Alerting:** watch the admin **Automation** block, or send the error workflow's report to a chat or an on-call tool.
