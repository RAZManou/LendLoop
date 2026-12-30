# LendLoop — Progress

> The single source of truth for project progress. Each work-item PR updates this file in its **last commit**, marking its item done. So this file on `main` always shows what is merged (see `AGENTS.md` §3).
> Legend: ✅ Done (merged) · ⏳ To do (includes items whose PR is still open; see `gh pr list`) · ⛔ Blocked

## Current status

- **Current milestone:** M1 — Foundation
- **Next step:** run `/mnext`. It will propose **M1.1**.
- **Waiting on the owner:** Clerk application setup (see "Owner setup checklist" below). It is needed to *test* sign-in in M1.1, not to start writing code.

## Work items

Milestones from `docs/implementation-plan.md` §8, split into PR-sized items.

| ID | Item | Depends on | Status | PR / commit |
|---|---|---|---|---|
| M0 | Implementation plan, architecture, automation contracts | — | ✅ Done | `22ee9a9` (pushed to `main` directly, before the PR workflow existed) |
| CH-1 | Agent workflow: `AGENTS.md`, `CLAUDE.md`, `/mnext` skill, progress file, `how-it-works.md` | M0 | ✅ Done | [PR #1](https://github.com/RAZManou/LendLoop/pull/1) |
| CH-2 | Workflow: each PR marks its item done in its last commit (no reconciliation commit) | CH-1 | ✅ Done | [PR #2](https://github.com/RAZManou/LendLoop/pull/2) |
| M1.1 | Scaffold Next.js 16 + TS strict + Tailwind + ESLint + Vitest; local Convex; Clerk ↔ Convex integration; `users` sync; public landing with `tools.listPublicAvailable` (name/category projection) | CH-1 | ⏳ To do | |
| M1.2 | n8n Docker Compose (n8n + runners 3.7.6, webhook-only proxy); **integration spike**: raw-body bytes, Crypto-node HMAC vs Convex Web Crypto, container ↔ host network path | CH-1 | ⏳ To do | |
| M2.1 | Full schema + validators + auth helpers; admin bootstrap; tools CRUD/archive; RBAC tests | M1.1 | ⏳ To do | |
| M2.2 | Loan state machine, date rules, availability derivation, overlap/overdue guards, concurrent-approval tests, outbox rows | M2.1 | ⏳ To do | |
| M2.3 | Admin functions (remove listing, all loans, trusted lender); fictional seed data; thin vertical-slice page | M2.2 | ⏳ To do | |
| M3.1 | UI: landing polish, All tools (filter + availability), tool detail + request form | M2.3 | ⏳ To do | |
| M3.2 | UI: My listings, My requests, Incoming requests, Notifications | M3.1 | ⏳ To do | |
| M3.3 | UI: Admin views; responsive/a11y pass | M3.2 | ⏳ To do | |
| M4.1 | Signing library + test vectors; signed `/automation/*` HTTP endpoints + contract tests | M1.2, M2.3 | ⏳ To do | |
| M4.2 | Outbox delivery action, retry/backoff, recovery cron, replay; **Workflow A** export | M4.1 | ⏳ To do | |
| M4.3 | **Workflow B** (daily overdue) + **error workflow**; fault injection; end-to-end verification in a clean n8n | M4.2 | ⏳ To do | |
| M5.1 | Playwright flows; GitHub Actions CI; secret scan | M3.3, M4.3 | ⏳ To do | |
| M5.2 | Security review pass; optional per-loan activity timeline (O1) | M5.1 | ⏳ To do | |
| M6.1 | README (setup, env vars, security, production notes), final verification, demo script, interview Q&A | M5.2 | ⏳ To do | |

## Decisions log

| Date | Decision |
|---|---|
| 2026-12-29 | Versions pinned (see plan §2). TypeScript 6.0.3 rather than 7, because typescript-eslint requires `<6.1.0` |
| 2026-12-30 | Plan approved by the owner |
| 2026-12-30 | **Local Convex deployment** (`npx convex dev --local`), so no tunnel is needed |
| 2026-12-30 | Owner OK to pull `n8nio/n8n:3.7.6` and `n8nio/runners:3.7.6` |
| 2026-12-30 | Workflow: every work item is validated by the owner, done on its own branch, delivered as a PR, and merged manually by the owner |
| 2026-12-30 | Each PR updates `progress.md` in its last commit, so merging the PR is what marks the item done |

## Owner setup checklist

Things only the owner can do: accounts, secrets, console clicks.

- [ ] **Clerk application** (needed to test M1.1):
  1. Go to <https://dashboard.clerk.com> and sign up (free).
  2. Click **Create application**. Name it `LendLoop`, enable **Email** (Google is optional), and click **Create**. This creates a *Development* instance.
  3. Open <https://dashboard.clerk.com/apps/setup/convex>, select `LendLoop`, and click **Activate Convex integration**. Copy the **Frontend API URL** it shows (it looks like `https://<words>-<nn>.clerk.accounts.dev`).
  4. In **Configure → API keys**, note the **Publishable key** (`pk_test_…`) and the **Secret key** (`sk_test_…`).
  5. Do **not** paste these keys into chat. Once M1.1 is on its branch, put them in `.env.local` (gitignored), then run `npx convex env set CLERK_JWT_ISSUER_DOMAIN <Frontend API URL>`. The M1.1 PR will give the exact commands.
- [ ] **Docker** running locally (needed for M1.2).
- [ ] Later (M2.3): create three demo users in the Clerk dev instance (lender, borrower, admin). Instructions will come in that PR.
