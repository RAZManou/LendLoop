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
4. Sign back in as `lender-demo`. Under "Incoming requests", click **Approve**. A second row, `outbox: loan.approved`, appears. Both stay `pending` until delivery is built in M4.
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
3. Optional, to check the integration (raw body bytes, HMAC, container → host path). Start `npm run dev` first if you also want the Convex part to be live:
   ```sh
   node n8n/spike/run-spike.mjs
   ```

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

### Environment variables

| Name | Where | Secret? |
|---|---|---|
| `CONVEX_DEPLOYMENT`, `NEXT_PUBLIC_CONVEX_URL`, `NEXT_PUBLIC_CONVEX_SITE_URL` | `.env.local`, written by `npx convex dev` | No |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | `.env.local` | No (public by design) |
| `CLERK_SECRET_KEY` | `.env.local` | **Yes** |
| `CLERK_FRONTEND_API_URL` | `.env.convex`, loaded into Convex by `npm run setup:convex-env` | No |
| `N8N_ENCRYPTION_KEY`, `N8N_RUNNERS_AUTH_TOKEN` | `.env` for Docker Compose | **Yes** |

| `N8N_TO_LENDLOOP_SECRET` | `.env.convex`, loaded into Convex by `npm run setup:convex-env` | **Yes** |

Without `N8N_TO_LENDLOOP_SECRET`, every `/automation/*` call answers `401`. The other signing secret and the webhook URL are added in M4.2. The demo walkthrough comes in M6.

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
