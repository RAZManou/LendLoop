---
name: mnext
description: Look at LendLoop's progress and plan, and propose the single next work item for the owner to validate. Use when the user types /mnext or asks what to do next.
disable-model-invocation: true
---

# /mnext — propose the next work item

Your job is to **propose**, not to start. Do not create branches, write code or edit files until the user explicitly validates the proposal.

## Steps

1. **Get the current state.**
   - `git fetch origin && git status -sb`. Note any uncommitted work, and whether the current branch is behind `origin/main`.
   - `gh pr list --state open` and `gh pr list --state merged --limit 10`.
   - Read `docs/progress.md`, then the relevant milestone in `docs/implementation-plan.md` (§8 and the acceptance checklist in §8.1).

2. **Check progress against the PRs.**
   - Each work-item PR marks its own item `✅ Done` in its last commit, so `docs/progress.md` on `main` already lists every merged item as done.
   - A PR that is **open** has not landed yet: its item is still `⏳ To do` on `main`, and it blocks everything that depends on it. Mention it.
   - A PR that was **closed without merging** never changed `main`, so its item is still `⏳ To do`. Ask the user why, if that is unclear.
   - If a merged PR's item is *not* `✅ Done` on `main` (an older PR, or a missed step), say so and fix it in the first commit of the next work branch, never on `main`.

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
3. Update `docs/how-it-works.md` (plus any other affected docs).
4. Run the checks.
5. Push the branch and open the PR using the template.
6. **Last commit:** update `docs/progress.md` (item `✅ Done` with the PR link, "Current status" updated), then push again.
7. Report the PR URL and the manual test steps, then **stop**. Never merge.
