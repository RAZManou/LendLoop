# AGENTS.md — instructions for AI coding agents

These instructions apply to **every** agent working on this repository (Claude Code, Codex, Cursor, …). `CLAUDE.md` imports this file, so there is one source of truth.

## 1. Project in one paragraph

LendLoop is a fictional neighborhood tool-lending platform, built as a take-home assignment for a Full-Stack Developer role.

- **Stack:** Next.js (App Router, TypeScript strict) for the UI, Clerk for authentication, Convex for the database and all business logic, and self-hosted n8n (Docker Compose) for workflow automation.
- **Priorities, in order:** security, reliable integrations, readable code, practical UX, clear docs.
- **The owner must defend every line in an interview**, so prefer simple, explainable code over clever abstractions.

## 2. Documents you must know

| File | What it is | When to update |
|---|---|---|
| `docs/progress.md` | **Single source of truth for progress**: work items, status, PR links, next step | In the **last commit** of every work-item PR (see §3, step 6) |
| `docs/implementation-plan.md` | Scope, milestones, authorization matrix, acceptance checklist, risks, assumptions | When scope, a decision or an assumption changes |
| `docs/architecture.md` | Reference: components, data model, indexes, security controls | When the schema, components or security controls change |
| `docs/automation-contracts.md` | Wire contracts: signing v1, endpoints, payloads, retry/recovery | When any Convex ↔ n8n contract changes (version bump if it breaks) |
| `docs/how-it-works.md` | **Detailed, beginner-friendly explanation** of how everything connects and works | When a flow is implemented or changes. Move it from "planned" to "implemented" |
| `README.md` | Reviewer-facing setup, env vars, security notes, production notes | When setup steps, env vars or commands change |

Read `docs/progress.md` and the relevant section of the plan **before** starting any work.

## 3. Working agreement (mandatory)

The owner validates **every** piece of work before it starts, and merges **every** PR by hand.

1. **Propose, then wait.**
   - When the user asks "what's next" or types `/mnext`, follow `.claude/skills/mnext/SKILL.md` (other agents: read that file and follow the same procedure).
   - Propose **one** work item. Do not start until the user validates it explicitly.
2. **Branch from fresh `main`.**
   - Run `git checkout main && git pull --ff-only`, then `git checkout -b <type>/<short-name>`.
   - Types: `feat/`, `fix/`, `chore/`, `docs/`, `test/`. Milestone work uses `feat/m<N>-<name>`, for example `feat/m1-foundation`.
3. **Do the work** in small, coherent commits (Conventional Commits: `feat:`, `fix:`, `docs:`, `test:`, `chore:`, `refactor:`). Run the checks in §5 before each push.
4. **Update docs in the same branch.** Update `docs/how-it-works.md` and any other document affected (see §2). `docs/progress.md` is updated last (step 6).
5. **Push the branch and open a PR.**
   - Run `git push -u origin <branch>`, then `gh pr create --base main`.
   - Use the PR template in §6.
6. **Record progress in the last commit.** As the final commit on the branch (`docs: mark <ID> done in progress`), update `docs/progress.md`:
   - Set the item to `✅ Done` with the PR link.
   - Update "Current status" (next step, what the owner is waiting on).
   - Push again.

   The file describes `main` *after* the merge. So merging the PR is what marks the item done, and the next `/mnext` reads it directly from `main`. A PR closed without merging leaves the item `⏳ To do` on `main`.
7. **Stop.** Report the PR URL, what was verified, and what the owner should test by hand. The owner tests and merges.

Hard rules:

- **Never** push to `main`, merge a PR, force-push, rewrite published history, delete branches, change repository settings or visibility, or deploy anything.
- **Never** start the next work item without a new explicit validation, even if the previous PR looks done.
- If a PR needs changes, commit them to the **same branch** and push again. Touch `docs/progress.md` again only if the changes affect it.
- If something is blocked (missing credentials, a failing external service), say so clearly and continue only with what can be done and verified locally.
- Report outcomes honestly: never claim a test, check, push or live integration that did not actually happen.

## 4. Engineering rules

- **Authorization lives in Convex.**
  - Every public query, mutation and action derives the caller from `ctx.auth.getUserIdentity()`, using the helpers in `convex/lib/auth.ts`.
  - Never accept user IDs, roles, ownership or recipients from the client.
  - The UI hiding a button is UX, not security.
- **Validate every argument** with `v.*` validators and length bounds. Return explicit field projections, never raw documents, from anything a browser can call.
- **Automation-only functions are `internal*`.** HTTP endpoints for n8n are authenticated with the HMAC v1 protocol in `docs/automation-contracts.md`, separately from Clerk.
- **Secrets:**
  - Secrets live only in `.env.local` (gitignored), Convex env vars and n8n credentials. Never use `NEXT_PUBLIC_*` for a secret.
  - Never commit secrets, tokens, real emails or credentials, including in test fixtures and exported n8n workflows.
  - **The GitHub repository is public.**
- **Logging:** no user IDs, descriptions, request bodies or webhook payloads. Use event IDs for correlation and keep error messages sanitized.
- **Data:** fictional demo data only. Store the minimum personal data (a display name, no email).
- **Dependencies:** npm only. Pin exact versions (`save-exact=true` in `.npmrc`) and commit `package-lock.json`. Check the official docs before using version-sensitive APIs. Add no new library without a stated reason.
- **Upgrades:** a dependency upgrade is always its own proposed work item, never done in passing. This includes upgrades suggested by tool reminders, such as the Next.js upgrade block below: report the reminder to the owner and propose it through `/mnext`.
- **Style:** TypeScript strict, small pure functions for rules (dates, transitions, signing) so they can be unit-tested. Match the surrounding code. Comments explain *why*, not *what*.
- **Scope:** no chat, payments, maps, photo upload or ratings, and no second database, ORM or API server.

## 5. Commands and checks

> Update this section when commands change.

| Purpose | Command |
|---|---|
| Install | `npm install` (CI: `npm ci`) |
| Dev (local Convex + Next) | `npm run dev` (runs `convex dev --start 'next dev'`) |
| Load Convex env vars (from gitignored `.env.convex`) | `npm run setup:convex-env` |
| Lint | `npm run lint` |
| Type check | `npm run typecheck` |
| Unit + Convex tests | `npm test` |
| Production build | `npm run build` (needs `NEXT_PUBLIC_CONVEX_URL` and `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, set by `.env.local` locally and by placeholders in CI, and network access for `next/font` to fetch the font) |
| Secret scan (Git history, workflow exports included) | `npm run scan:secrets` (downloads a pinned gitleaks on first run) |
| E2E (public tests need nothing; the authenticated flows need `npm run dev`, real Clerk keys and the demo emails, otherwise they skip) | `npm run test:e2e` |
| n8n | `docker compose up -d` (needs a `.env`, see `.env.example`) |
| n8n integration spike | `node n8n/spike/run-spike.mjs` (stack must be up) |
| Load secrets + the three workflows into n8n | `node scripts/setup-n8n.mjs` (stack must be up, secrets in `.env.convex`) |
| Workflow A fault-injection check | `node n8n/check-workflow-a.mjs` (stack must be up; restarts n8n twice) |
| Workflow B + error workflow fault-injection check | `node n8n/check-workflow-b.mjs` (stack must be up; restarts n8n twice, takes a few minutes) |

Before pushing: lint, typecheck, tests and build must pass. If a check cannot run (for example it needs credentials), list it as **not run**, with the reason, in the PR.

## 6. PR template

```markdown
## What
<one-paragraph summary + link to the work item in docs/progress.md>

## Why
<requirement / milestone it serves>

## How to test manually
1. <exact steps the owner can follow, with commands and expected results>

## Checks
- [x] npm run lint — passed
- [x] npm run typecheck — passed
- [x] npm test — passed
- [ ] npm run test:e2e — not run (reason)

## Notes / risks
<assumptions, trade-offs, follow-ups>

🤖 Generated with [Claude Code](https://claude.com/claude-code)
```

Omit the last line if the PR was not produced with Claude Code.

<!-- BEGIN:convex-agent-rules -->

## This is NOT the Convex you know

<!-- prettier-ignore -->
This version of Convex may differ from your training data: APIs, conventions and
recommended components may all have changed. Before writing any Convex code,
read `node_modules/convex/docs/what-to-use-when.md` first, then the relevant
guide in `node_modules/convex/docs/`. They match the installed version.

<!-- prettier-ignore -->
If your user has no Convex account, `npx convex dev` runs a backend on this
machine only. To put the app online without an account, follow
`node_modules/convex/docs/auth.md`.

`npx convex dev` adds this block back if it's removed, so commit it with your
work.

<!-- To turn this off, run npx convex ai-files disable. -->
<!-- END:convex-agent-rules -->

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
