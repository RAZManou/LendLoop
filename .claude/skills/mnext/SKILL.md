---
name: mnext
description: Look at LendLoop's progress and plan, and propose the single next work item for the owner to validate. Use when the user types /mnext or asks what to do next.
disable-model-invocation: true
---

# /mnext — propose the next work item

Your job is to **propose**, not to start. Do not create branches, write code or edit files (except the progress reconciliation in step 2) until the user explicitly validates the proposal.

## Steps

1. **Get the current state.**
   - `git fetch origin && git status -sb`. Note any uncommitted work, and whether the current branch is behind `origin/main`.
   - `gh pr list --state open` and `gh pr list --state merged --limit 10`.
   - Read `docs/progress.md`, then the relevant milestone in `docs/implementation-plan.md` (§8 and the acceptance checklist in §8.1).

2. **Reconcile progress.**
   - Look for any item marked `🔍 In review` in `docs/progress.md` whose PR is now **merged**. Note it as done. The status change is committed as the first commit of the next work branch, never on `main`.
   - A PR that is **open** still blocks everything that depends on it. Mention it.
   - A PR that was **closed without merging** puts its item back to `⏳ To do`. Ask the user why, if that is unclear.

3. **Choose the next item.**
   - Take the first `⏳ To do` item whose dependencies are merged.
   - Prefer the thin vertical slice and the riskiest integration first, as the plan says.
   - Keep the item small enough for one reviewable PR. If a milestone is too big, propose splitting it, and add the split items to `docs/progress.md` as part of that work.

4. **Present the proposal** in this shape, and keep it short:

   ```markdown
   ## Next: <ID> — <title>
   **Why now:** <dependency / risk reasoning, 1–2 lines>
   **Branch:** `feat/<...>`
   **Scope:** <bullets of what will be built/changed>
   **Out of scope:** <what is deliberately left for later>
   **Done when:** <acceptance criteria from the plan, checkable>
   **I need from you:** <credentials, console steps, decisions — or "nothing">
   **You will test manually by:** <short preview of the manual test>
   **Estimated effort:** <from the plan>
   ```

   If there is something the user must do first (for example a Clerk console step), give **exact, numbered steps**.

5. **Stop and wait.** Ask: "Validate this item, or adjust it?"

## After the user validates

Follow `AGENTS.md` §3 exactly:

1. Branch from fresh `main`.
2. Implement in small commits.
3. Update `docs/progress.md` (status `🔍 In review`) and `docs/how-it-works.md` (plus any other affected docs).
4. Run the checks.
5. Push the branch, open the PR using the template, and add the PR number to `docs/progress.md` in a follow-up commit.
6. Report the PR URL and the manual test steps, then **stop**. Never merge.
