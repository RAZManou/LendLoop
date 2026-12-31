# LendLoop

**Borrow what you need. Lend what you don’t.**

LendLoop is a fictional neighborhood tool-lending platform, built as a full-stack take-home assignment with Next.js, Clerk, Convex and n8n.

> 🚧 Work in progress. See [progress](docs/progress.md) for the current status.

- [Progress](docs/progress.md): work items, status, PRs, owner setup checklist
- [How it works](docs/how-it-works.md): a detailed, guided explanation of how everything connects
- [Implementation plan](docs/implementation-plan.md): scope, milestones, authorization matrix, acceptance checklist, risks
- [Architecture](docs/architecture.md): components, data model, availability rules, security model
- [Automation contracts](docs/automation-contracts.md): HMAC signing v1, endpoints, idempotency, retry and recovery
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
| Production build | `npm run build` |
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

Without `N8N_TO_LENDLOOP_SECRET`, every `/automation/*` call answers `401`. Without `LENDLOOP_TO_N8N_SECRET` and `N8N_REQUEST_EVENTS_WEBHOOK_URL`, nothing is sent to n8n: outbox rows stay `pending`, and the rest of the app works. The demo walkthrough comes in M6.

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

### Try the signed endpoints (M4.1)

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
