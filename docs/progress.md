# LendLoop — Progress

> The single source of truth for project progress. Each work-item PR updates this file in its **last commit**, marking its item done. So this file on `main` always shows what is merged (see `AGENTS.md` §3).
> Legend: ✅ Done (merged) · ⏳ To do (includes items whose PR is still open; see `gh pr list`) · ⛔ Blocked

## Current status

- **Current milestone:** M7 (design) is complete. M7.1–M7.3 (PRs #21–#23), M7.4 (design system v2, PR #24) and M7.5 (v2 on every screen, clickable loan and listing cards, PR #25) are merged. Every planned work item is done.
- **Next step:** run `/mnext` to pick an optional follow-up: a "Deploying to Vercel" README section (Convex cloud, Clerk development instance, the app without n8n), the `ws` advisories (a `convex` dependency item), a CSP `script-src` with nonces, rate limiting, README screenshots, or the optional activity timeline O1.
- **Waiting on the owner:** follow the README in a fresh directory with your Clerk keys (the one check that was not run), and follow `docs/demo-script.md` by hand. That hand test also closes the UX item of the acceptance checklist (validation messages are the part not re-checked in M7.3). Look at the Admin screen with your admin account too: M7.5 could not screenshot it, because no demo user is an admin in the local data (the `admin-access` browser test needs `admin-demo` to be one).

## Work items

Milestones from `docs/implementation-plan.md` §8, split into PR-sized items.

| ID | Item | Depends on | Status | PR / commit |
|---|---|---|---|---|
| M0 | Implementation plan, architecture, automation contracts | — | ✅ Done | `22ee9a9` (pushed to `main` directly, before the PR workflow existed) |
| CH-1 | Agent workflow: `AGENTS.md`, `CLAUDE.md`, `/mnext` skill, progress file, `how-it-works.md` | M0 | ✅ Done | [PR #1](https://github.com/RAZManou/LendLoop/pull/1) |
| CH-2 | Workflow: each PR marks its item done in its last commit (no reconciliation commit) | CH-1 | ✅ Done | [PR #2](https://github.com/RAZManou/LendLoop/pull/2) |
| M1.1 | Scaffold Next.js 16 + TS strict + Tailwind + ESLint + Vitest; local Convex; Clerk ↔ Convex integration; `users` sync; public landing with `tools.listPublicAvailable` (name/category projection) | CH-1 | ✅ Done | [PR #3](https://github.com/RAZManou/LendLoop/pull/3) |
| M1.2 | n8n Docker Compose (n8n + runners 3.7.6, webhook-only proxy); **integration spike**: raw-body bytes, Crypto-node HMAC vs Convex Web Crypto, container ↔ host network path | CH-1 | ✅ Done | [PR #4](https://github.com/RAZManou/LendLoop/pull/4) |
| M2.1 | Full schema + validators + auth helpers; admin bootstrap; tools CRUD/archive; RBAC tests | M1.1 | ✅ Done | [PR #5](https://github.com/RAZManou/LendLoop/pull/5) |
| M2.2 | Loan state machine, date rules, availability derivation, overlap/overdue guards, concurrent-approval tests, outbox rows | M2.1 | ✅ Done | [PR #6](https://github.com/RAZManou/LendLoop/pull/6) |
| M2.3 | Admin functions (remove listing, all loans, users, trusted lender); loan read queries (`listMine`, `listIncoming`, `get`); fictional seed data | M2.2 | ✅ Done | [PR #7](https://github.com/RAZManou/LendLoop/pull/7) |
| M2.4 | Thin vertical-slice page (sign in, list a tool, borrow, approve, see the outbox row); Clerk demo users | M2.3 | ✅ Done | [PR #8](https://github.com/RAZManou/LendLoop/pull/8) |
| M3.1 | UI: landing polish, All tools (filter + availability), tool detail + request form | M2.4 | ✅ Done | [PR #9](https://github.com/RAZManou/LendLoop/pull/9) |
| M3.2 | UI: My listings, My requests, Incoming requests, Notifications | M3.1 | ✅ Done | [PR #10](https://github.com/RAZManou/LendLoop/pull/10) |
| M3.3 | UI: Admin views; responsive/a11y pass | M3.2 | ✅ Done | [PR #11](https://github.com/RAZManou/LendLoop/pull/11) |
| M4.1 | Signing library + test vectors; signed `/automation/*` HTTP endpoints + contract tests | M1.2, M2.3 | ✅ Done | [PR #12](https://github.com/RAZManou/LendLoop/pull/12) |
| M4.2 | Outbox delivery action, retry/backoff, recovery cron, replay; **Workflow A** export | M4.1 | ✅ Done | [PR #13](https://github.com/RAZManou/LendLoop/pull/13) |
| M4.3 | **Workflow B** (daily overdue) + **error workflow**; fault injection; end-to-end verification in a clean n8n | M4.2 | ✅ Done | [PR #14](https://github.com/RAZManou/LendLoop/pull/14) |
| M5.1a | GitHub Actions CI (lint, typecheck, tests, build); gitleaks secret scan of the history and workflow exports | M3.3, M4.3 | ✅ Done | [PR #15](https://github.com/RAZManou/LendLoop/pull/15) |
| M5.1b | Playwright flows (public page in CI, authenticated flows credential-gated) | M5.1a | ✅ Done | [PR #16](https://github.com/RAZManou/LendLoop/pull/16) |
| M5.2 | Security review pass (the optional activity timeline O1 was not done) | M5.1b | ✅ Done | [PR #17](https://github.com/RAZManou/LendLoop/pull/17) |
| M5.3 | Admin screen: workflow failure reports, failed events, replay | M4.3, M3.3 | ✅ Done | [PR #18](https://github.com/RAZManou/LendLoop/pull/18) |
| M6.1 | README (setup, env vars, security, production notes), final verification, demo script, interview Q&A | M5.2, M5.3 | ✅ Done | [PR #19](https://github.com/RAZManou/LendLoop/pull/19) |
| M7.1 | Design foundation: color, type and spacing tokens, logo and favicon, new header and footer, landing page with a hero and a short "how it works" for new visitors, shared UI pieces (buttons, cards, badges, empty states) with hover and focus animations | M6.1 | ✅ Done | [PR #21](https://github.com/RAZManou/LendLoop/pull/21) |
| M7.2 | Design of the product screens: All tools, tool detail and request form, My listings, My requests, Incoming, Notifications. Icons, cards, status badges, hover animations, and short help texts on every screen and form | M7.1 | ✅ Done | [PR #22](https://github.com/RAZManou/LendLoop/pull/22) |
| M7.3 | Design of Admin and the final pass: Admin screens, error and loading states, `prefers-reduced-motion`, contrast and keyboard check, mobile layout, performance check (bundle size, images, fonts), README and demo script screenshots or wording updated | M7.2 | ✅ Done | [PR #23](https://github.com/RAZManou/LendLoop/pull/23) |
| M7.4 | Design system v2 (owner feedback): Plus Jakarta Sans through `next/font`, logo and wordmark, pill tab header with a phone menu, tokens (radii, shadows, gradients), buttons, fields, `Select`, filter chips, badges, tool card covers, wider container, landing page | M7.3 | ✅ Done | [PR #24](https://github.com/RAZManou/LendLoop/pull/24) |
| M7.5 | Apply v2 to every remaining screen: loan, listing, notification and admin cards; whole-card links with the All tools hover on loan and listing cards (their buttons stay separate); tool page and request form; section headings; error and not-found pages; checks re-run | M7.4 | ✅ Done | [PR #25](https://github.com/RAZManou/LendLoop/pull/25) |

### M7 — Design (added 2026-12-31, after the original plan)

Goal: a modern, clean, easy-to-understand interface with some personality. Frontend only: **no change to Convex functions, schema or the automation contracts**.

Rules for the three items:

- **Understandable first:** every screen and form gets a one-line description of what it is for, and each empty state says what to do next.
- **Motion with restraint:** hover and focus animations on cards and buttons, and short transitions only. All of it stops under `prefers-reduced-motion`.
- **Not by color alone:** keep text and icons on every status, and keep contrast at WCAG AA. The M3.3 accessibility work must not regress.
- **No new library by default:** use Tailwind, CSS and inline SVG icons and logo. A library (for example an icon set or an animation package) is added only if the owner agrees when the item is proposed, with the reason and an exact pin (AGENTS.md §4).
- **Stay in scope:** no chat, payments, maps, photo upload or ratings. The tool "photo" is an icon by category, not an upload.
- **Keep the tests meaningful:** the Playwright flows look for visible text and roles, so changed labels are updated in the same PR. `npm run lint`, `typecheck`, `npm test`, `npm run build` and the public e2e tests must still pass.

## Decisions log

| Date | Decision |
|---|---|
| 2026-12-29 | Versions pinned (see plan §2). TypeScript 6.0.3 rather than 7, because typescript-eslint requires `<6.1.0` |
| 2026-12-30 | Plan approved by the owner |
| 2026-12-30 | **Local Convex deployment** (`npx convex dev --local`), so no tunnel is needed |
| 2026-12-30 | Owner OK to pull `n8nio/n8n:3.7.6` and `n8nio/runners:3.7.6` |
| 2026-12-30 | Workflow: every work item is validated by the owner, done on its own branch, delivered as a PR, and merged manually by the owner |
| 2026-12-30 | Each PR updates `progress.md` in its last commit, so merging the PR is what marks the item done |
| 2026-12-30 | **npm** instead of pnpm (owner's tooling). Exact pins through `.npmrc`, and `package-lock.json` is committed |
| 2026-12-30 | Convex issuer env var named `CLERK_FRONTEND_API_URL` (owner's existing name), declared in `convex/convex.config.ts` |
| 2026-12-30 | ESLint 9.39.5 (not 10) and Vitest 5.1.2, checked in M1.1 |
| 2026-12-30 | Owner OK to pull `caddy:2.11.9-alpine` (webhook-only proxy) |
| 2026-12-30 | M1.2 spike result: Raw Body gives exact bytes and the Crypto-node HMAC matches Web Crypto, so no fallback is needed. The Convex local backend listens on `0.0.0.0`, so containers reach it through `host.docker.internal` |
| 2026-12-30 | M2.2: `by_borrower` replaced by `by_borrower_status` (the 10-pending limit becomes an exact bounded read). New error codes `INVALID_TRANSITION` and `LIMIT_REACHED` |
| 2026-12-30 | M2.4: added `loans.listEvents` (participants and admins only, no recipient or event ID) so the slice page can show the outbox rows without an admin account |
| 2026-12-30 | M2.3 split in two: backend (admin functions, loan reads, seed) and the vertical-slice page (new M2.4). Added `admin.listUsers`, which the trusted-lender screen needs to pick a user |
| 2026-12-30 | M3.1: the request form has dates only. `loans` has no message field and M3.1 makes no backend change |
| 2026-12-30 | M3.2: added `notifications.listMine` (own rows, newest first, no recipient or loan in the projection). The page stays empty until n8n writes notifications in M4 |
| 2026-12-30 | M3.3: no backend change. The admin Listings block reuses `tools.listActive`, and the removal dialog counts pending requests from `admin.listLoans`. The a11y pass fixed unannounced form errors and added a skip link |
| 2026-12-30 | M4.1: `N8N_TO_LENDLOOP_SECRET` is declared `v.optional` in `convex.config.ts`, so a fresh clone still deploys. Unset means every endpoint answers 401 (fail closed). The nonce purge cron was added here (every 30 min), not in M4.2 |
| 2026-12-30 | M4.1: Convex-side env vars live in a gitignored `.env.convex`, loaded by `npm run setup:convex-env` (`convex env set --force --from-file`). Convex functions cannot read `.env.local`, so this replaces the separate `npx convex env set` commands |
| 2026-12-30 | M4.2: Convex send timeout raised from 10 s to 40 s, above n8n's worst case for Workflow A (34 s). The recovery cron re-schedules due rows without checking for an existing job, since the claim makes a duplicate harmless. Both are in the contract |
| 2026-12-30 | M4.2: `LENDLOOP_TO_N8N_SECRET` and `N8N_REQUEST_EVENTS_WEBHOOK_URL` are `v.optional` in `convex.config.ts`. Unset means `deliverEvent` stops before claiming, so rows stay `pending` and the app works without n8n |
| 2026-12-30 | M4.2: `scripts/setup-n8n.mjs` loads both secrets (from `.env.convex`) and Workflow A into n8n, with fixed credential IDs. Open point for M4.3: `admin.replayEvent` has no UI, because no admin screen lists failed events. Propose it with the error-workflow admin view |

| 2026-12-31 | M4.3: no Convex failure switch (`LENDLOOP_FAULT_INJECTION`). The checks use a fake Convex that fails on demand, and Workflow B is started with `n8n execute` (a production-style run, so the Error Trigger fires). Plan, contract and how-it-works updated |
| 2026-12-31 | M4.3: a loan that fails in Workflow B does not stop the others. The run fails once at the end, so the error workflow fires once per run. The error workflow must be published, and `setup-n8n.mjs` does it. Open point: no screen lists `workflowFailures` or offers replay. Propose it as its own item |
| 2026-12-31 | M5.1 split into M5.1a (CI and secret scan, no credentials) and M5.1b (Playwright, needs Clerk testing tokens). Owner approved the split and the new tool: gitleaks 8.30.1, pinned with its SHA-256 |
| 2026-12-31 | M5.1a: the secret scan reads the Git history, so a finding in a pushed commit stays. One fake CI placeholder was reviewed and listed by fingerprint in `.gitleaksignore`. The scan does not cover uncommitted files, because `.env.local` holds real keys and is gitignored |
| 2026-12-31 | M5.1b: `@clerk/testing` 2.3.22 added (owner approved). Sign-in uses a one-time ticket for the demo email, so no test password exists. CI runs only the public tests (option a): they need no Convex or Clerk, on a build with a well-formed `pk_live_` fake key made at run time, because Clerk's middleware rejects a malformed key and redirects on a `pk_test_` one. Authenticated flows stay local, and skip with a reason when keys or emails are missing |
| 2026-12-31 | M5.2: security headers added (CSP without `script-src`, because a strict one needs nonces and Clerk tuning). A guard test lists the public Convex functions (24 then, 26 after M5.3). `npm audit` shows 4 `ws` advisories through `convex`, and the suggested fix is a downgrade, so it is not applied: a dependency change is its own item. O1 (activity timeline) is not done. M5.3 added for the admin failures screen, and M6.1 now depends on it |
| 2026-12-31 | M5.3: two read queries added, `admin.listFailedEvents` and `admin.listWorkflowFailures` (admin only, newest 50, no recipient or loan). The Replay button reuses `admin.replayEvent` unchanged |
| 2026-12-31 | M6.1: verification run. Passed: lint, typecheck, 506 tests, build, secret scan, both fault-injection checks, 18 browser tests (the authenticated flows ran for the first time), and a clean clone with `npm ci`, lint, typecheck, tests and build. Not run: the full setup in a fresh directory (needs real Clerk keys), and the demo script by hand. Acceptance checklist ticked except UX |
| 2026-12-31 | M7.1: terracotta (`brand-*`) and sage (`accent-*`) tokens in Tailwind `@theme`, a system font stack (no download, no CSP change), and a hand-drawn SVG logo, favicon and icon set. No new library. Cards are class strings in `components/ui/styles.ts` rather than a component, like the buttons. The "Available" and "Approved" badges moved from green to sage (icon and word kept) |
| 2026-12-31 | M7.3: wording only in the README and demo script, no screenshots (option a; screenshots can be their own item). All loans reuses `LoanCard` with an `admin` view. A root `app/not-found.tsx` replaces Next.js's default 404. Clerk's user menu button had no keyboard focus ring: its unlayered CSS beats Tailwind's layered utilities, so the ring uses the `!` modifier through `appearance.elements` (re-check on a Clerk upgrade) |
| 2026-12-31 | Owner feedback after M7.3: the design is too basic. Design v2 split into M7.4 (building blocks) and M7.5 (screens). Owner chose: Plus Jakarta Sans through the built-in `next/font` (no new package; files fetched at build time and self-hosted, so the build needs network), keep terracotta and sage, and a menu button on phones |
| 2026-12-31 | M7.4: filter chips got category icons, not the proposed counts (counts would need a second unfiltered subscription or a backend change, and would be wrong past the 100-tool limit). `body` has `word-spacing: 0.06em` because the font's spaces are narrow. PR screenshots could not be attached (`gh` cannot upload images), so they stayed local |

## Owner setup checklist

Things only the owner can do: accounts, secrets, console clicks.

- [x] **Clerk application** `LendLoop` created, with the Convex integration activated. Keys go in `.env.local`, and the issuer goes in `.env.convex`, loaded with `npm run setup:convex-env` (see README "Local setup").
- [x] **Docker** running locally (used by M1.2). Create the Compose `.env` as described in the README.
- [x] Create three demo users in the Clerk dev instance (lender, borrower, admin), to test `/slice` (README "Try the vertical slice").
- [x] **Browser tests (M5.1b):** add `E2E_LENDER_EMAIL`, `E2E_BORROWER_EMAIL`, `E2E_ADMIN_EMAIL` to `.env.local` (Clerk dev demo users), then `npm run test:e2e` with `npm run dev` running (README "End-to-end tests").
- [ ] Connect n8n (M4.2, and M4.3 for Workflow B and the error workflow): add `LENDLOOP_TO_N8N_SECRET` and `N8N_REQUEST_EVENTS_WEBHOOK_URL` to `.env.convex`, run `npm run setup:convex-env`, then `node scripts/setup-n8n.mjs` (README "Automation stack", steps 3–4). Re-run the script after merging M4.3 so n8n gets the new workflows.
