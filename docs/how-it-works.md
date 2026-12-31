# How LendLoop works — a guided tour

This document explains, in plain language and in detail, **how every piece of LendLoop is connected and why it is built this way**. It is written so that you can rebuild the reasoning yourself and defend it in an interview.

`architecture.md` is the compact reference (tables, fields, indexes). This file is the story behind it.

> **Implementation status:** everything below is built. Each section carries a status tag:
> `🧪 Implemented & tested` (unit, Convex or browser tests) · `🔌 Verified end-to-end` (also run against the real n8n or the real Clerk and Convex).

---

## Table of contents

1. [The big picture](#1-the-big-picture)
2. [The four building blocks](#2-the-four-building-blocks)
3. [Convex concepts you need](#3-convex-concepts-you-need)
4. [Authentication: from "Sign in" to a trusted user](#4-authentication-from-sign-in-to-a-trusted-user)
5. [Authorization: who may do what](#5-authorization-who-may-do-what)
6. [The public landing page](#6-the-public-landing-page)
7. [Tools and listings](#7-tools-and-listings)
8. [Loans: dates, states, availability and conflicts](#8-loans-dates-states-availability-and-conflicts)
   - [8b. Admin functions and demo data](#8b-admin-functions)
   - [8c. The vertical-slice page](#8c-the-vertical-slice-page)
   - [8d. The product screens: All tools, tool detail, request form](#8d-the-product-screens-all-tools-tool-detail-request-form)
   - [8e. My listings, My requests, Incoming, Notifications](#8e-my-listings-my-requests-incoming-notifications)
   - [8f. Admin screens and the accessibility pass](#8f-admin-screens-and-the-accessibility-pass)
   - [8g. The look: design tokens and shared UI pieces](#8g-the-look-design-tokens-and-shared-ui-pieces)
   - [8h. The product screens' design](#8h-the-product-screens-design)
   - [8i. The admin design and the final pass](#8i-the-admin-design-and-the-final-pass)
   - [8j. Design v2: font, header, logo and cards](#8j-design-v2-font-header-logo-and-cards)
   - [8k. Design v2 on every screen: clickable cards](#8k-design-v2-on-every-screen-clickable-cards)
9. [Automation part 1: the outbox](#9-automation-part-1-the-outbox)
10. [Automation part 2: signing requests (HMAC v1)](#10-automation-part-2-signing-requests-hmac-v1)
11. [Workflow A: request notifications, step by step](#11-workflow-a-request-notifications-step-by-step)
12. [Workflow B: daily overdue reminders, step by step](#12-workflow-b-daily-overdue-reminders-step-by-step)
13. [When things go wrong: retries, recovery, the error workflow and replay](#13-when-things-go-wrong-retries-recovery-the-error-workflow-and-replay)
14. [Local setup: what runs where and how they reach each other](#14-local-setup-what-runs-where-and-how-they-reach-each-other)
15. [Where secrets and configuration live](#15-where-secrets-and-configuration-live)
16. [Glossary](#16-glossary)

---

## 1. The big picture

`🔌 Verified end-to-end` (the [demo script](./demo-script.md) walks through all of it)

LendLoop is a small marketplace with three kinds of people:

- **Visitors** (not signed in) can see which tools are available, showing only the name and category.
- **Users** (signed in) list their own tools, borrow other people's tools, and approve, decline or close loans on their own tools.
- **Admins** can moderate: remove listings, see all loans, and mark trusted lenders.

Behind the scenes, an automation system (n8n) sends a **mock notification** whenever a loan changes, and sends a **daily reminder** to anyone holding a tool past its due date.

```mermaid
flowchart LR
    B["Browser<br/>(Next.js UI)"] -- "1. sign in" --> CL["Clerk"]
    CL -- "2. short-lived JWT" --> B
    B -- "3. queries & mutations + JWT<br/>(WebSocket)" --> CX["Convex<br/>(database + business logic)"]
    CX -- "4. signed webhook" --> N["n8n"]
    N -- "5. signed write-back" --> CX
    CX -- "6. live update" --> B
```

The key design idea, in one sentence:

> **Convex is the only place where decisions are made and data is stored.** Next.js shows things, Clerk says *who* you are, and n8n turns events into messages. None of them can change business state except by asking Convex, and Convex checks every request.

---

## 2. The four building blocks

`🔌 Verified end-to-end`

### Next.js (the UI)

- It uses the **App Router** (`app/` folder): each folder is a route, `layout.tsx` wraps pages, and `page.tsx` is the page.
- Most interactive pages are **client components** (`"use client"`). They call Convex through React hooks: `useQuery` to read and `useMutation` to write.
- `proxy.ts` (called `middleware.ts` before Next 16) runs Clerk's `clerkMiddleware()` on every request. It keeps the Clerk session cookie fresh and **redirects** signed-out visitors away from app pages.
  - That redirect is **only convenience (UX)**. The real protection is in Convex; see §5.
- Next.js has **no API routes for business logic**, which means there is no second backend to secure.

### Clerk (identity)

- It handles sign-up, sign-in, passwords and email codes, and sessions.
- It issues a **JWT** (a signed token) that proves "this request comes from Clerk user `user_abc`".
- We **do not** store roles in Clerk. Clerk answers *who*; Convex decides *what they may do*.

### Convex (database + backend)

- It is a hosted (or, for us, **local**) backend that holds the **tables**, and the **functions** that read and write them.
- Every rule lives in its functions: who may approve a loan, whether dates overlap, whether a tool is available.
- It pushes changes to the browser in real time. When a loan is approved, the borrower's screen updates without a refresh.

### n8n (workflow automation)

- It is a visual workflow tool, self-hosted in Docker.
- We use it for three workflows:
  - **A**: turn loan events into notifications.
  - **B**: send daily overdue reminders.
  - **Error**: report failures.
- n8n is treated as an **external, partly trusted service**. It must prove its identity on every call, and Convex never lets it pick *who* gets a notification.

---

## 3. Convex concepts you need

`🧪 Implemented & tested`

Convex has **five kinds of functions**. Choosing the right one is a big part of the design.

| Kind | Can read DB | Can write DB | Can call the internet | Transactional | Used for |
|---|---|---|---|---|---|
| `query` | ✅ | ❌ | ❌ | ✅ (consistent snapshot) | Reading data for the UI; **reactive** |
| `mutation` | ✅ | ✅ | ❌ | ✅ **all-or-nothing** | Every state change (create tool, approve loan, …) |
| `action` | via `runQuery`/`runMutation` | via `runMutation` | ✅ `fetch` | ❌ | Calling n8n |
| `httpAction` | via `runQuery`/`runMutation` | via `runMutation` | ✅ | ❌ | Endpoints n8n calls (`/automation/*`) |
| `internalQuery` / `internalMutation` / `internalAction` | same as above | | | | Functions **browsers can never call**: automation, seed, admin bootstrap |

The important properties:

- **Mutations are transactions.** If anything throws halfway, *nothing* is saved. This is what makes "change the loan **and** record the notification event" safe: either both happen or neither does.
- **Mutations are serializable, using optimistic concurrency control (OCC).**
  - Convex records which data each mutation **read**.
  - If two mutations conflict (one wrote something the other read), Convex commits one of them and **automatically re-runs** the other against the new data.
  - Section 8 uses this to prevent double bookings.
- **Queries are reactive.** The browser *subscribes* to a query, and Convex re-runs it whenever data it depends on changes, then pushes the new result over the WebSocket.
- **Actions are not transactional**, and a scheduled action runs **at most once**. That is why we never rely on an action alone for anything important; §9 explains the outbox that makes it safe.
- **Validators** (`v.string()`, `v.id("tools")`, …) check every argument *before* our code runs, and reject unknown fields.
- **Indexes** make lookups fast and bounded, for example "all approved loans of tool X ordered by start date".
- **Scheduler and crons.**
  - `ctx.scheduler.runAfter(0, fn, args)` inside a mutation schedules `fn` **only if the mutation commits**.
  - `crons.ts` runs functions on a timer; we use one for recovery.

---

## 4. Authentication: from "Sign in" to a trusted user

`🧪 Implemented & tested` (M1.1, admin bootstrap in M2.1)

```mermaid
sequenceDiagram
    participant U as Browser
    participant CK as Clerk
    participant CX as Convex
    U->>CK: Click "Sign in to lend or borrow" → sign in
    CK-->>U: Session cookie
    U->>CK: ConvexProviderWithClerk asks for a JWT (audience "convex")
    CK-->>U: JWT signed by Clerk (expires quickly, auto-refreshed)
    U->>CX: WebSocket: auth token = JWT
    CX->>CK: (cached) fetch Clerk's public keys from the issuer domain
    CX->>CX: Verify signature, issuer, audience, expiry
    U->>CX: mutation users.ensureCurrentUser()
    CX->>CX: identity.tokenIdentifier → find or create users row (role = "user")
    CX-->>U: { displayName, role, isTrustedLender }
```

Step by step:

1. **The Clerk ↔ Convex link** is configured once, on both sides:
   - **Clerk dashboard:** "Activate Convex integration". Clerk then issues tokens meant for Convex.
   - **Convex (`convex/auth.config.ts`):** "trust tokens issued by `CLERK_FRONTEND_API_URL` with `applicationID: "convex"`."
   - `CLERK_FRONTEND_API_URL` is set **on the Convex deployment** (from the gitignored `.env.convex`, through `npm run setup:convex-env`), not in `.env.local`: Convex functions run inside Convex and never read the Next.js env file.
   - It is declared in `convex/convex.config.ts`. That makes it typed (`env.CLERK_FRONTEND_API_URL`) and makes a deploy fail with a clear message if it is missing.
2. **In the browser**, `app/layout.tsx` wraps everything in `<ClerkProvider>` and then `<ConvexClientProvider>` (`components/ConvexClientProvider.tsx`).
   - That small client component creates the `ConvexReactClient` and renders `<ConvexProviderWithClerk>`, which gets a fresh JWT from Clerk automatically and attaches it to the Convex connection.
   - The order matters: the Convex provider reads Clerk's state, so Clerk must be outside.
   - The page uses Convex's `<AuthLoading>`, `<Unauthenticated>` and `<Authenticated>` rather than Clerk's own components. Convex's versions wait until **Convex** has validated the token, not just until Clerk has a session, so nothing inside `<Authenticated>` calls Convex too early.
3. **In every Convex function**, `ctx.auth.getUserIdentity()` returns the **verified** identity (or `null`). It contains `tokenIdentifier`, a stable, unique string made of the issuer plus the Clerk user ID.
4. **Our own `users` table** maps `tokenIdentifier` to `{ displayName, role, isTrustedLender }`.
   - `components/CurrentUser.tsx` is rendered only inside `<Authenticated>`. It calls `ensureCurrentUser` once, then shows the result of the reactive `users.current` query.
   - On first sign-in, `ensureCurrentUser` creates the row with `role: "user"` and `isTrustedLender: false`. On later sign-ins it only refreshes the display name. It **never** changes the role or the trust flag.
   - Two racing first sign-ins cannot create two rows: the lookup and the insert happen in the same mutation, and Convex's OCC re-runs one of them, which then finds the row.
   - Only the display name is copied from Clerk. **No email** is stored.
   - The display name comes from `toDisplayName` (`convex/lib/displayName.ts`), a small pure function: it takes the first usable claim among `name`, `givenName` and `preferredUsername`, trims it, caps it at 60 characters, and skips anything containing `@`, so an email can never slip in. If nothing is usable, it falls back to "Neighbor". An email-only Clerk sign-up has no name claim, so it shows "Neighbor" until a name is set in Clerk.
5. **Admin bootstrap.** There is deliberately *no button and no public function* that makes someone an admin. The project owner runs a CLI command, which calls an **internal** mutation (`internal.users.bootstrapAdmin`). Browsers cannot call internal functions at all.
   - The mutation takes the `tokenIdentifier` of an existing `users` row, so the person must have signed in once. It sets `role: "admin"`, and running it twice changes nothing. An unknown token gives `NOT_FOUND`.
   - With `npm run dev` running in another terminal:
     ```sh
     npx convex data users                      # shows each row, including its tokenIdentifier
     npx convex run users:bootstrapAdmin '{"tokenIdentifier":"<copy it from the row>"}'
     ```
   - A test asserts that `bootstrapAdmin` is not in the public `api` object, and that `ensureCurrentUser` rejects `role` or `isTrustedLender` arguments.

**Why this matters:**

- Even if someone edits the JavaScript in their browser, they cannot change who they are (the JWT is signed by Clerk) or what role they have (the role sits in Convex, and only internal or admin code writes it).

---

## 5. Authorization: who may do what

`🧪 Implemented & tested` (helpers and tools in M2.1, loans in M2.2)

Every private Convex function starts with one of a few **helpers** in `convex/lib/auth.ts`:

```ts
const me = await requireUser(ctx);          // UNAUTHENTICATED if no identity, or no users row
const me = await requireAdmin(ctx);         // FORBIDDEN unless role === "admin"
const { user, tool } = await requireToolOwner(ctx, toolId);   // NOT_FOUND, or FORBIDDEN unless me owns it
const loan = await requireLender(ctx, loanId);      // NOT_FOUND, or FORBIDDEN unless me is the loan's lender
```

- A valid token alone is not enough. `requireUser` also needs a `users` row, because the role lives on that row. A test covers "valid identity, no row".
- `requireToolOwner` gives **admins no exception**. Editing someone else's listing is not moderation. Admins get dedicated `admin.*` functions instead (see section 8b).
- Errors are `ConvexError`s with a code from a fixed list (`convex/lib/errors.ts`): `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `INVALID_INPUT`, `CONFLICT`, `INVALID_TRANSITION`, `LIMIT_REACHED`, `HAS_OPEN_LOANS`. The messages are fixed text, so an error never echoes what the caller sent. Tests assert the code, not just "it failed".

Example: what happens when someone calls `loans.approve({ loanId })`:

1. The validator checks that `loanId` is a valid `loans` ID. Anything else is rejected before our code runs.
2. `requireUser`: is there a verified identity, and a `users` row for it?
3. Load the loan: does it exist? Is `loan.lenderId === me._id`? If not, `FORBIDDEN`. **Admins get no exception here.** Admin is a moderation role, not a "do anything" role.
4. Is the transition allowed (`pending → approved`)? If not, `INVALID_TRANSITION`.
5. Business guards: tool still active, no overlapping approved loan, no overdue loan on this tool, start date not in the past.
6. Write the change **and** the outbox event, in the same transaction.

Notice what the client **never** sends:

- A user ID, a role, a lender ID or a recipient. The server works all of these out.
- So a malicious client cannot claim "I am the lender" (privilege escalation), or act on someone else's loan by guessing an ID (IDOR/BOLA).

The full matrix is in `implementation-plan.md` §6.

---

## 6. The public landing page

`🧪 Implemented & tested` (M1.1, polished in M3.1, redesigned in M7.1)

The landing page (`app/page.tsx` → `components/PublicToolList.tsx`) has three parts:

- **A hero:** what LendLoop is, a sign-in button and a "See how it works" link for visitors, and "Browse all tools" and "List a tool" for signed-in users.
- **"How it works":** three steps (list a tool, request dates, borrow and bring it back), so a new visitor gets the idea before signing in. It is plain text in the page: no query.
- **"Available tools":** the public list described below. The list itself calls **one dedicated public query**, `tools.listPublicAvailable`, which:

1. Reads active tools through the `by_status` index, newest first, capped at 50 results.
2. Keeps only tools that are **available today** (see §8). Tools that are on loan or overdue today are left out.
3. Returns **only** `{ name, category }` for each tool. No ID, no owner, no description, no dates.

Why a *dedicated* query instead of reusing the signed-in catalog query and hiding fields in the UI?

- Whatever a query returns travels over the network, and anyone can read it in the browser's dev tools.
- Hiding a field in the React component does not protect it. The only real protection is **not sending it at all**.
- A test (`tests/convex/tools.test.ts`) asserts the exact keys of each returned object.
- The query also declares a `returns` validator. Convex checks every result against it, so a field added by mistake makes the query fail instead of leaking.
- With no ID in the result, the React list uses the position as its `key`. That is fine for a read-only list.

---

## 7. Tools and listings

`🧪 Implemented & tested` (M2.1, plus the admin path in M2.3)

- **Create:**
  - `tools.create({ name, category, condition, description })`. The owner is the caller, always.
  - Lengths are bounded (name 2–80 chars, description ≤ 500), and category and condition come from fixed lists.
  - `v.string()` cannot express a length, so `parseToolText` (`convex/lib/toolFields.ts`) trims first and then checks the bounds. `"  a "` is therefore too short.
- **Edit:** `tools.update`, owner only, and only the fields above. Status, owner and timestamps are not arguments, and the validator rejects any extra field, so a client cannot send them. An archived tool cannot be edited (`CONFLICT`).
- **Read:**
  - `tools.listActive` (optional category filter) and `tools.listMine` (the caller's own tools, archived ones included) return at most 100 rows.
  - `tools.get` hides an archived tool from everyone but its owner, answering `NOT_FOUND` as if it never existed.
  - All three return an explicit projection: the owner's display name and trust flag, and an `isOwner` boolean. The owner's ID is never sent.
- **Remove = archive (soft delete).** Rows are never physically deleted, so loan history always points at a real tool.
  - **The owner** may archive only if the tool has **no pending or approved loans**. Otherwise they get `HAS_OPEN_LOANS`. Archiving twice is harmless.
  - **An admin** may archive any tool with `admin.removeListing` (M2.3):
    - Its **pending** requests are auto-declined (`reason: listing_removed`), and the borrowers are notified.
    - Its **approved** loans are kept, so the lender can still confirm the return. History is preserved.
    - The tool is archived **first**, so nobody can file a new request while the pending ones are being declined. Running it again is harmless: it archives nothing twice and declines whatever is still pending.
- **Trusted Lender:** a boolean on the owner's `users` row, set only by admins. Authenticated views show a badge next to the owner's name.

---

## 8. Loans: dates, states, availability and conflicts

`🧪 Implemented & tested` (M2.2). The rules are pure functions in `convex/lib/loanRules.ts`, and the mutations are in `convex/loans.ts`.

### Dates

- All loan dates are **UTC date-only strings**, `YYYY-MM-DD`. There are no times and no time zones, which removes a whole class of bugs.
- **End dates are inclusive.** A loan from `2027-01-10` to `2027-01-12` covers three days.
- **"Today" is computed on the server, in UTC.** The browser's clock is never trusted.
- A loan becomes **overdue on the day after its end date**: `endDate < today`.

### States

```mermaid
stateDiagram-v2
    [*] --> pending: borrower requests
    pending --> approved: lender approves
    pending --> declined: lender declines (or admin removes listing)
    approved --> returned: lender confirms return
```

- **Overdue is not a state.** It is **computed**: `approved`, not returned, and `endDate < today`.
  - If overdue were a stored state, something would have to flip it every night, and it could drift.
  - Computing it means it is always correct.
- `declined` and `returned` are final, historical records.

### Availability (also computed, never a stored boolean)

For a tool, looking at its approved, unreturned loans:

| Situation | Shown as |
|---|---|
| Archived | not listed |
| Some loan is overdue | "Overdue — not back yet" |
| Some loan covers today | "On loan until <endDate>" |
| Only future bookings | "Available" (+ "next booked from <date>") |
| No approved loans | "Available" |

A future booking does **not** make a tool look unavailable today. Whether a *specific date range* is free is a separate check, done when you request or approve.

### Preventing double bookings (the most important rule)

- **Requests may overlap.** Two people can both ask for the same weekend.
- The decision happens at **approval**. `approve` looks up all approved, unreturned loans of the tool (through the `by_tool_status` index) and rejects the approval if any of them overlaps the requested range: `a.start ≤ b.end AND b.start ≤ a.end`.
- It also rejects approval if the tool is **currently overdue**: someone still has it, so promising it to someone else would be wrong.

What if two approvals happen **at the same moment**? For example, the lender double-clicks on two different overlapping requests from two tabs:

1. Both `approve` mutations read the tool's approved loans: none overlap yet.
2. Mutation 1 commits and inserts an approved loan.
3. Mutation 2 tries to commit. Convex sees that the data it **read** (the approved loans of this tool) has changed since it read it, and **re-runs** it.
4. On the re-run, mutation 2 sees the new approved loan and fails with `CONFLICT`.

Result: **exactly one** approval wins. No locks are needed; serializable transactions give us this for free. Tests check it.

### The four loan functions (`convex/lib/loanRules.ts` + `convex/loans.ts`)

| Function | Who | Main guards (errors) |
|---|---|---|
| `loans.request` | Any signed-in user except the tool's owner | Tool active (`NOT_FOUND`), not your own tool (`FORBIDDEN`), valid dates: start ≥ today, end ≥ start, ≤ 30 days, start ≤ today + 180 days (`INVALID_INPUT`). No overlap with an approved loan, and no second pending request on the same tool (`CONFLICT`). At most 10 open pending requests (`LIMIT_REACHED`) |
| `loans.approve` | The lender | Loan pending (`INVALID_TRANSITION`). Tool active, start date not passed, no overdue loan on the tool, no overlap with an approved loan (`CONFLICT`) |
| `loans.decline` | The lender | Loan pending (`INVALID_TRANSITION`) |
| `loans.markReturned` | The lender | Loan approved (`INVALID_TRANSITION`). Works even if the tool was archived since |

- **The borrower and the lender are never arguments.** The borrower is the caller. The lender is copied from the tool's owner when the request is created.
- **"Today" is the server's UTC date.** The pure functions take it as a parameter, which is why the unit tests can use fixed dates.
- **Why at most 10 pending requests can be checked exactly:** the limit itself bounds the read, so the code reads at most 10 rows and never a partial sample.
- **Seeing availability:** every tool view carries `availability` (`available`, `on_loan` or `overdue`, with the due date or the next booking). `tools.checkAvailability(toolId, start, end)` tells the request form whether a range is free and lists the taken ranges, without any borrower identity.
- **Stale display:** a query cannot re-run when midnight passes, so a screen left open may show yesterday's availability until the data changes or the page reloads. Display only: every rule is re-checked inside the mutations.
- **Test limitation:** `convex-test` does not run mutations truly in parallel, so the `Promise.all` race test proves the logic (the second approval sees the first), not Convex's own conflict retry. Convex documents that guarantee.

### Reading loans (`convex/lib/loanView.ts`)

| Function | Who | What it returns |
|---|---|---|
| `loans.listMine` | Any signed-in user | Loans where the caller is the **borrower** ("My requests") |
| `loans.listIncoming` | Any signed-in user | Loans where the caller is the **lender** ("Incoming requests") |
| `loans.get` | The borrower, the lender, or an admin | One loan. Anyone else gets `FORBIDDEN`, so a guessed ID reveals nothing |
| `loans.listEvents` | The borrower, the lender, or an admin | The outbox rows of one loan: `type`, `state`, `attempts`, `occurredAt`. Same access rule as `loans.get`, and no recipient, event ID or error details |

- **Same projection everywhere.** Each loan carries the tool name, both display names, the dates, the status, `isOverdue`, and `isBorrower` / `isLender` flags for the viewer. It never carries a user ID or token.
- **Each status is read separately** (up to 50 each, then merged newest first, 100 max). A long history of returned loans therefore cannot push open requests out of the list.
- **Overdue is derived**, as for tools: `isOverdue` is computed from the end date and the server's UTC "today".

---

## 8b. Admin functions

`🧪 Implemented & tested` (M2.3). All of them are in `convex/admin.ts`, and each starts with `requireAdmin`, which reads the role stored in Convex.

| Function | What it does |
|---|---|
| `admin.listLoans` | Every loan, newest first (optionally one status). Same projection as above |
| `admin.listUsers` | Display name, role and trust flag per user, plus the ID the admin needs to pick someone. No token identifier |
| `admin.setTrustedLender` | Grants or revokes the badge, recording `trustedAt` when granted. Doing it twice is harmless |
| `admin.removeListing` | Archives any tool, declines its pending requests (`listing_removed`) with a `loan.declined` outbox event for each borrower, and keeps approved loans |
| `admin.listFailedEvents` | The outbox events in the terminal `failed` state, newest first, at most 50: `eventId`, `type`, `attempts`, `lastAttemptAt`, `lastError`, `occurredAt`. No recipient or loan. The event ID is there because `admin.replayEvent` takes it |
| `admin.listWorkflowFailures` | The newest 50 reports from the n8n error workflow: workflow name, execution ID, failed node, short message, time |
| `admin.replayEvent` | Puts a `failed` event back in the queue with the same `eventId` (see §13) |

- **Admins have no implicit power over loans.** An admin who is not the lender still cannot approve, decline or return. A test covers it.
- **Nobody can promote themselves.** The role is set only by the CLI (`users:bootstrapAdmin`), and the trust flag only by `admin.setTrustedLender`. A test shows an ordinary user failing to set their own badge.

### Demo data (`convex/seed.ts`)

`npx convex run seed:run` fills a local deployment with three fictional neighbors, seven tools and five loans (one current, one overdue, one pending, one returned, one declined). The loan dates are offsets from today, so there is always an overdue and a current loan whichever day you run it.

- **Safe to run twice.** Users are matched by a `seed|…` identifier (it cannot collide with a real Clerk identity, so seeded people can never sign in), tools by owner and name. Loans are only created with a newly created tool, so a second run changes nothing.
- **It writes no outbox rows**, on purpose: seeded history must not trigger notifications.
- **It is an internal function**, so no browser can call it.

---

## 8c. The vertical-slice page

`🧪 Implemented & tested` (M2.4) for the backend read. The page itself is checked by hand. It lives at `/slice` and stays as a developer walkthrough of the backend. The real screens are in §8d.

**Why it exists:** it proves the whole chain from a real browser before the polished UI is built. Clerk sign-in, a Convex mutation, the state machine and the outbox row are all exercised by clicking.

**What it shows**, in four sections:

1. **List a tool** calls `tools.create`. The owner is never sent: Convex takes it from the signed-in identity.
2. **Borrow a tool** lists other people's active tools and calls `loans.request` with two dates.
3. **My requests** (`loans.listMine`) and **Incoming requests** (`loans.listIncoming`). On an incoming request, the lender gets Approve, Decline or Mark returned depending on the status.
4. Under every loan, the **outbox rows** from `loans.listEvents`, one per transition. They stay `pending` until delivery is built in M4.2.

**Things worth knowing:**

- **The page waits for your `users` row.** Every private function needs it (see §4), so the sections render only once `users.current` returns something. Rendering them earlier would make their queries throw.
- **Errors are safe to show.** Our errors carry a fixed message (`convex/lib/errors.ts`), and `lib/errorMessage.ts` shows that message. Anything else becomes a generic sentence.
- **The UI is not the security.** The Approve button appears only for the lender, but `requireLender` in Convex is what actually blocks anyone else.

---

## 8d. The product screens: All tools, tool detail, request form

`🧪 Implemented & tested` for the date rules (M3.1, unit tests). The main flows are covered by the browser tests of M5.1b (§15, "Browser tests"), and the rest is checked by hand. My listings, My requests, Incoming and Notifications are in §8e, and the admin screens in §8f. The M7.2 redesign of these screens is in §8h.

**The shared pieces**

- **`SiteHeader`** sits in the root layout, so every page has the same header: logo, the navigation links (All tools, My listings, My requests, Incoming, Notifications; signed-in users only), sign-in or the user menu. It also holds `CurrentUser`, which creates your `users` row right after sign-in (see §4).
- **`SignedInGate`** wraps each private screen. A visitor sees a sign-in prompt. A signed-in user sees the content once their `users` row exists, because a private query run before that would throw. It is UX only: the Convex queries refuse a signed-out caller on their own.
- **`AvailabilityBadge`** shows the state with an icon *and* a word (✓ Available, ⏱ On loan until a date, ⚠ Overdue since a date), never color alone.
- **`LoadingMessage`, `EmptyMessage`, `ErrorMessage`** give every screen the same three states.

**All tools (`/tools`)**

- Calls `tools.listActive`. The category filter is an argument of that query, served by the `by_status_category` index, so the browser never downloads tools it will not show.
- Each card links to the detail page and shows the owner's name, a "Trusted lender" mark, and today's availability. Your own tools are marked "Your tool".

**Tool detail (`/tools/<id>`)**

- The ID in the URL is untrusted text. `tools.get` validates it as a tool ID and answers `NOT_FOUND` for a missing tool or for an archived tool you do not own. `error.tsx` catches that and shows the safe message with a way back.
- "Already booked" lists the approved ranges from `tools.checkAvailability` over the next 180 days, the furthest ahead a loan may start. The ranges carry no borrower name.

**The request form (`components/tools/RequestForm.tsx`)**

- **Client checks are hints.** `lib/loanForm.ts` reuses the pure rules from `convex/lib/loanRules.ts` (no past start, end not before start, at most 30 days, at most 180 days ahead) and also compares the dates with the booked ranges. The button stays disabled and a sentence says what to change. The browser's clock and the page's data can be wrong or edited, so `loans.request` checks every rule again with the server's own clock.
- **Double-submit protection.** A click sets a `useRef` flag at once, because a React state update would only apply after the next render, and two fast clicks could both pass. The button also shows "Sending…" and is disabled while the request runs.
- **Errors.** A `CONFLICT` (the dates were taken a moment ago, or you already asked for this tool) becomes a sentence that says what to change. Every other code shows its fixed server message.
- **No message field.** The request carries only the tool and the dates. The data model has no free-text message on a loan, so none was added.
- **Your own tool.** The owner sees "You cannot borrow your own tool" instead of the form. Convex would answer `FORBIDDEN` anyway.

---

## 8e. My listings, My requests, Incoming, Notifications

`🧪 Implemented & tested` for the Convex side (`notifications.listMine` has RBAC tests) and the pure helpers (unit tests). The screens are checked by hand, and the browser tests cover the sign-in gate (§15, "Browser tests"). Their M7.2 redesign is in §8h.

**One page per screen**, all wrapped in `SignedInGate`: `/listings`, `/requests`, `/incoming`, `/notifications`. Each shows loading, empty and error states. An error that a page does not catch falls to `app/error.tsx`, which shows the safe server message.

**My listings (`/listings`)**

- A form to list a tool, then a card per tool from `tools.listMine`, archived ones included so the owner keeps the history.
- **One form for create and edit** (`ToolForm`). It has no owner or status field: `tools.create` takes the owner from the caller. `lib/toolForm.ts` mirrors the server's length bounds (name 2 to 80, description up to 500, after trimming) to give a sentence before the click. `parseToolText` on the server is the real check.
- **Archive** asks first. If the tool has a pending or approved request, Convex answers `HAS_OPEN_LOANS` and the card shows that message. An archived tool shows "Archived" and has no buttons, because `tools.update` refuses it.

**My requests (`/requests`) and Incoming (`/incoming`)**

- Both use `LoanList`, which calls `loans.listMine` or `loans.listIncoming` and splits the result into three blocks with `groupLoans`: waiting for an answer, approved (lent out), history. Which loans appear is Convex's decision (the caller's own side only). The component never filters by user.
- **Status by icon and word.** `LoanStatusBadge` shows ⏳ Pending, ✓ Approved, ✕ Declined, ↩ Returned, plus ⚠ Overdue when the server says `isOverdue`.
- **Lender buttons** (only on Incoming): Approve, Decline, Mark returned. Each opens a confirmation dialog, because none can be undone. The dialog is the native `<dialog>` element, which traps the focus, closes on Esc and gives the focus back to the button, so there is no focus code to get wrong. Cancel comes first so it has the default focus.
- **Double-submit protection.** `useAction` (`lib/useAction.ts`) flips a `useRef` flag at once, like the request form, and the buttons are disabled while an action runs.
- **Errors in plain words.** `INVALID_TRANSITION` (someone already handled it) and an approval `CONFLICT` (the dates overlap, the start date passed, or the tool is overdue or removed) get a sentence that says what to do. Anything else shows the fixed server message.
- The lists are live queries: after you approve, the card moves to "Lent out" by itself, and the borrower's page updates in their own browser.

**Notifications (`/notifications`)**

- `notifications.listMine` returns the caller's rows, newest first (an index on recipient and time, at most 50). The recipient is the caller, never an argument. The projection is only `_id`, kind, message and time: no recipient, loan or idempotency key.
- n8n writes the rows through a signed endpoint (Workflow A in §11, Workflow B in §12). Without n8n connected the page shows its empty state. The tests insert rows directly to prove each user sees only their own.

---

## 8f. Admin screens and the accessibility pass

`🧪 Implemented & tested` for the pure helper (`countPendingByTool`, unit tests) and the `admin.*` functions (RBAC tests since M2.3). The screens are checked by hand, and the browser tests cover the sign-in gate (§15, "Browser tests"). The M7.3 redesign of this page is in §8i.

**One page, `/admin`**, wrapped in `SignedInGate` and then `AdminGate`. M3.3 changes no backend function: the screens call the `admin.*` functions of §8b. M5.3 added the Automation block below, with its two read queries.

- **Who sees it.** The header shows an "Admin" link only when `users.current` says the role is `admin`, and `AdminGate` shows a plain "not allowed" message to everyone else. Both are UX. If a non-admin forced the calls, Convex would answer `FORBIDDEN` from `requireAdmin`, which reads the role stored in the database.
- **All loans** (`admin.listLoans`). A status filter that runs in Convex (an index on status), the same status badges as the other screens, and who borrows from whom. It is read-only: admins cannot approve, decline or return.
- **Listings.** Uses `tools.listActive` (every signed-in user may read it) and `admin.removeListing`. The confirmation dialog says how many pending requests will be declined. That count comes from the pending admin loans already in the browser (`countPendingByTool`), so no new query was needed. The success message lives in the parent list, because a removed tool leaves the list and its row with it.
- **Users** (`admin.listUsers`). A button grants or revokes the Trusted Lender badge (`admin.setTrustedLender`). It uses the same double-submit guard as the other screens.
- **Automation** (`admin.listFailedEvents`, `admin.listWorkflowFailures`, M5.3). "Failed events" lists the outbox events that gave up after five attempts, with their error, and a **Replay** button that calls `admin.replayEvent`. The row leaves the list when the event goes back to `pending`, because the query is live. "n8n workflow failures" is read-only. Both lists have an empty state, and a replay that fails (for example because someone else replayed the same event first) shows its error under the button.

**The accessibility and responsive pass (all M3 screens)**

- **Form errors are announced.** The messages of the request form and the tool form sit in an always-present `aria-live="polite"` region, and the fields point to them with `aria-describedby`. Before, the link was on a disabled button, which keyboard users cannot reach.
- **Skip link.** The first tab stop is "Skip to main content". It is hidden until focused and jumps to `<main id="main">`.
- **Buttons that repeat say what they act on.** "Remove listing" and the trust button carry an `aria-label` that starts with the visible text and adds the tool or user name, so a screen reader list of buttons is not twelve identical entries.
- **Shared loading and empty messages** on the landing page too, so the states look and sound the same everywhere.
- **Mobile.** Lists are one column and become two from the `sm` breakpoint. The header, nav and form rows wrap. The dialog is at most the screen width minus 2rem.
- **Already in place:** status told by icon and word, never color alone. The native `<dialog>` traps focus. Every control has a visible focus outline.

## 8g. The look: design tokens and shared UI pieces

`🧪 Implemented & tested` (M7.1). The browser tests still pass on the new look. Contrast was checked by computing the color ratios, and the rest by hand.

M7 changes only the frontend. No Convex function, schema or automation contract changed.

- **Design tokens** live in `app/globals.css`, in Tailwind's `@theme` block. Tailwind turns each one into utilities: `--color-brand-700` becomes `bg-brand-700`, `text-brand-700`, and so on.
  - **Terracotta** (`brand-*`) is the main color: primary buttons, the logo, the current page in the nav.
  - **Sage** (`accent-*`) is the one accent: the "how it works" icons and the "Available" and "Approved" badges.
  - The neutrals are still Tailwind's stone scale.
  - There are also a large heading size (`text-display`), a card radius and two card shadows.
- **Contrast.** The text color pairs were checked against WCAG AA (at least 4.5:1). For example, white on `brand-700` is 6.4:1. The ratios are in a comment next to the tokens.
- **No new library.** In M7.1 the font was the operating system's own (a system font stack). Since M7.4 it is Plus Jakarta Sans, self-hosted through Next.js's built-in `next/font` (§8j), still with no new package and no CSP change. The logo (`components/ui/Logo.tsx`), the favicon (`app/icon.svg`, which Next.js links automatically) and the icons (`components/ui/Icon.tsx`) are hand-drawn inline SVG. Icons are always `aria-hidden`, because the text next to them already says what they mean.
- **Shared pieces** (`components/ui/`):
  - `styles.ts` holds the class strings for buttons, fields, links, cards, interactive cards and badges. Every screen then looks and focuses the same way, and a change in one place changes every screen.
  - `StateMessage.tsx` holds the loading, empty and error messages. `EmptyMessage` takes an optional `action` (the next step, for example a link), which M7.2 uses on the product screens.
  - The status badges now use SVG icons instead of emoji, which looked different on every system. They still show an icon **and** a word.
- **Header and footer.**
  - The header is sticky. The skip link sits above it (`z-30` vs `z-20`), and `scroll-padding-top` keeps anchor jumps from landing under it.
  - The current nav item is underlined as well as colored, so it does not rely on color alone.
  - The footer says the data is fictional and links to the source code.
  - The page content sits in a `flex-1` wrapper, so the footer stays at the bottom of short pages.
- **Motion with restraint.**
  - Hover and focus changes are short transitions (150–300 ms).
  - Anything that moves (a card lifting, the logo turning, the arrow sliding) uses Tailwind's `motion-safe:` variant, so it never runs when the operating system asks for reduced motion.
  - As a safety net, a `prefers-reduced-motion` rule in `globals.css` makes every remaining transition and animation instant.

## 8h. The product screens' design

`🧪 Implemented & tested` (M7.2). The browser tests pass on the new screens without a change, because no label, role or button name they look for changed. The layout was checked from screenshots, at desktop and phone widths.

M7.2 redesigns All tools, the tool page and its request form, My listings, My requests, Incoming and Notifications. It changes only the frontend: no Convex function, schema or contract.

- **Every screen says what it is for.** `PageHeader` (`components/ui/PageHeader.tsx`) shows the title, an icon and one line about the screen. Every form and every list block (for example "Needs your answer" or "Lent out") has a short help text under its heading.
- **Every empty state says what to do next.** It uses the `action` slot of `EmptyMessage`. For example, an empty My requests links to All tools, and an empty category offers "Show all categories".
- **A category icon instead of a photo.** Photo upload is out of scope, so `CategoryIcon` draws one icon per category (a drill for power tools, a tent for camping, and so on). The category name is always written next to it. The icons are new paths in `Icon.tsx`, so there is still no icon library.
- **Tool cards are one big link.** The tool name is the only link in the card. Its `::after` pseudo-element covers the whole card, so clicking anywhere on the card opens the tool, and a screen reader still hears just the tool name. The card lifts on hover (`motion-safe:` only) and shows the focus ring of the link inside it.
- **The category filter is real radio buttons drawn as chips.** The inputs are visually hidden (`sr-only`) and the labels are styled with Tailwind's `has-checked:` and `has-focus-visible:` variants. The browser then gives arrow-key navigation and "1 of 8" announcements for free, with no script of our own.
- **Who lends and whether they are trusted.** `OwnerLine` shows "Lent by …" or "Your tool", plus the `TrustedBadge` when an admin has marked the lender as trusted. The All tools help text explains the badge, instead of a tooltip that touch screens never show.
- **The tool page** puts the tool in a header card. The request form sits in its own card next to the description and the booked dates (one column on phones). The form starts with a hint that spells out the rules from `convex/lib/loanRules.ts` (at most 30 days, starting within 180 days). The hint is linked to the date fields with `aria-describedby`, so it is not part of their labels.
- **Loan cards** show who, the dates and the length in days (`lengthInDays`, the same rule the server uses). An overdue loan gets a line that says what to do: the borrower is asked to bring the tool back, and the lender to confirm the return once it is back. The lender's buttons carry icons too.
- **Form hints and results.** Field hints sit outside the `<label>` and are linked with `aria-describedby`, so a field's accessible name stays its label alone. `ToolForm` builds its IDs with `useId`, because the "list" form and an "edit" form can be on the page at once. Successes and failures now use one `ResultMessage` (a `status` or an `alert`, with an icon), instead of ✓ and ✕ characters.
- **Not by color alone, still.** Status badges keep their word and icon. The selected chip is filled, not just colored. The notification kinds keep their label next to their icon.

## 8i. The admin design and the final pass

`🧪 Implemented & tested` (M7.3). The browser tests pass without a change, because no heading, label or button name they look for changed. The rest was checked with screenshots and short Playwright scripts that were not kept (see "How it was checked" below).

M7.3 redesigns the admin page and the error screens, then checks the whole app. It changes only the frontend: no Convex function, schema or contract.

**The admin page**

- **Same parts as the product screens.** `PageHeader` at the top, then links that jump to the four blocks (All loans, Listings, Users, Automation), because the page is long. Each block has a help text under its heading, and so does each of the two Automation lists.
- **All loans reuses `LoanCard`**, with a third view, `as="admin"`. It says "Ada borrows from Bob", has no buttons (an admin cannot answer a request), and its overdue line says the lender confirms the return. An empty filter offers "Show all statuses".
- **Listings** show the category icon, the owner line with the trusted badge (`OwnerLine`, the same as on All tools), and the pending count.
- **Users** show an Admin badge (a key icon, so it does not look like the trusted lender's shield) and the `TrustedBadge`.
- **Automation** cards show the attempts, the last error and the event ID (in a monospace font, wrapped on small screens). Replay has the loop icon from the logo.
- **Errors under a button** use `ResultMessage`, like the rest of the app, instead of a ✕ character.
- **`Detail`** (an icon and one fact) moved from `LoanCard` to `components/ui/Detail.tsx`, because the admin cards use it too.
- **The "not allowed" message** stays an alert, and now offers a link to All tools.

**Error screens**

- Both `error.tsx` files (the app-wide one and the tool page's) render one `ErrorScreen` (`components/ui/ErrorScreen.tsx`): a card with the sanitized message from `errorMessage`, a **Try again** button (Next.js's `reset`) and a way out.
- **`app/not-found.tsx`** is new. Before, a wrong address showed Next.js's plain default page. It now shows a "Page not found" card inside the normal header and footer, with links to All tools and the home page. It is a Server Component, so it sends no JavaScript.

**Fixes found by the checks**

- **Clerk's user menu button had no keyboard focus ring.** Clerk's styles are not in a CSS layer, and they remove the outline. Tailwind's utilities are in `@layer utilities`, and unlayered CSS always beats layered CSS, whatever the specificity. So the ring is passed through Clerk's `appearance.elements.userButtonTrigger` with Tailwind's `!` (important) modifier.
- **The footer links** got the same focus ring as every other link.
- **The confirmation dialog** uses the card radius and shadow, like the rest of the app.

**How it was checked**

- **Mobile.** Every signed-in screen was screenshotted at 375 px and 1280 px wide, and the page width was measured at 375 px: no screen scrolls sideways. Cards go to one column, and badges and buttons wrap.
- **Keyboard.** A script pressed Tab through `/admin` and recorded each stop and its outline: skip link, logo, nav, user menu, the four jump links, the filter, then each card's link and button, in reading order. Every stop shows a 2px outline.
- **Reduced motion.** With `prefers-reduced-motion: reduce` emulated, a tool card's transition is 0.00001 s instead of 0.2 s.
- **Contrast.** The text and background pairs were computed from Tailwind's oklch values and our tokens. All pass WCAG AA (4.5:1). The lowest is `stone-500` on the page background, at 4.6:1. The one lighter color (`stone-400`) is a decorative arrow icon, which is hidden from screen readers.
- **Performance** (as measured in M7.3, before the font of §8j). All client JavaScript is about 293 KiB gzipped, mostly React, Clerk and Convex. The admin screen's own code is about 7 KiB gzipped. CSS is about 6 KiB gzipped. Nothing else is downloaded: the font is the system's own, and the only image is the SVG favicon.

## 8j. Design v2: font, header, logo and cards

`🧪 Implemented & tested` (M7.4). The browser tests pass without a change. The rest was checked with screenshots and short Playwright scripts that were not kept (see "How it was checked" below).

M7.4 makes the look more modern. It changes only the frontend: no Convex function, schema or contract, and no new npm package. M7.5 applies the same pieces to the remaining screens (§8k).

**Font**

- **Plus Jakarta Sans**, loaded in `app/layout.tsx` with `next/font/google`, which is part of Next.js.
  - The font files are downloaded **at build time** and served from our own domain. The browser never calls Google, and the CSP needs no change (it sets no `font-src`).
  - The build therefore needs network access once (CI has it).
  - `next/font` sets a CSS variable (`--font-jakarta`) on `<html>`. The `--font-sans` token points at it, in an `@theme inline` block because its value is a variable. The system font stack stays as the fallback while the file loads.
  - Only the Latin file (about 27 KiB) is downloaded for English text. The other subsets load only if a page uses their characters (`unicode-range`).
- **Word spacing.** The font's spaces are narrow, and browsers that round glyph widths to whole pixels made small text look glued together ("Signin"). `body` gets `word-spacing: 0.06em`. Browsers reset that property on buttons, inputs and selects, and Tailwind's base styles do not re-inherit it, so `globals.css` sets `word-spacing: inherit` on them.

**Tokens and shared class strings** (`app/globals.css`, `components/ui/styles.ts`)

- Larger radii (`rounded-card` is 1.25rem), two-layer shadows, and a hover shadow tinted with terracotta, so a lifted card glows a little. A soft terracotta glow sits behind the top of every page.
- **One width for everything:** `containerClass` (`max-w-6xl`) is used by the header, the footer and every page, so the tool grid can show three columns.
- **Buttons:** primary is a gradient from `brand-600` to `brand-700` (white text passes AA on both: 5.0:1 and 6.4:1). New `ghostButtonClass` for quiet actions such as the menu button.
- **Fields:** taller, rounder, and on focus the border turns `brand-600` with a soft 4px glow. The border change means the focus does not rely on the glow alone. `aria-invalid` turns the border red.
- **`Select`** (`components/ui/Select.tsx`) is a native `<select>` with the browser's arrow hidden (`appearance-none`) and our chevron drawn on top. Being native, it keeps keyboard use, screen readers and phone pickers.
- **Filter chips** (`chipClass`) carry the category icon. The checked chip is filled dark, not just recolored.
- `sectionTitleClass` and `sectionHelpClass` give every block heading the same look (the landing page in M7.4, every other screen since M7.5).

**Logo and header**

- **The logo** (`components/ui/Logo.tsx`) is the same two-arrow mark on a gradient tile. The tile is a CSS gradient on a `<span>`, not an SVG gradient: an SVG gradient needs an `id`, and two logos on one page (header and footer) would share it. The wordmark is "Lend" in ink and "Loop" in `brand-700`. The favicon (`app/icon.svg`) draws the same mark.
- **Desktop (from `lg`):** the tabs sit in a pill-shaped bar, each with the icon of its screen's `PageHeader`. The current tab is a raised white pill with `aria-current="page"`: a change of shape, not only of color. "Hi, name" shows from `xl`, where there is room.
- **Phones and tablets (below `lg`):** six tabs would wrap onto several rows, so they move into a panel under the header.
  - The **Main menu** button has `aria-expanded` and `aria-controls`.
  - Esc closes the panel and puts the focus back on the button, and following a link closes it.
  - The current item has a terracotta bar on its left as well as its color.
- Both navs are named "Main", and only one is ever visible (the other is `display: none` or not rendered), so the browser tests still find exactly one.
- `CurrentUser` is hidden with CSS on small screens, never unmounted, because it creates the user's row after sign-in.

**Cards and badges**

- **Tool cards have a cover** (`CategoryCover` in `components/ui/CategoryIcon.tsx`): a tinted, dotted panel with the category icon on a frosted tile, like a product photo. Each category has its own soft tint, also used by `CategoryIcon`. The tints are decoration only: the category is always written.
- The whole card is still one link (the `::after` trick of §8h). On hover it lifts, its edge turns terracotta, the icon tile tilts and the arrow fills. All of that movement is `motion-safe:`.
- **Availability badges** use a colored dot before the word, and "Available" pulses softly (`motion-safe:` only). The word is still there, so the state never relies on color alone.
- The landing page's tool cards use the same cover but do not lift, because a visitor cannot open a tool. Only clickable cards lift.

**The landing page**

- A two-column hero: the text and calls to action, three short promises with check marks, and a tilted stack of preview cards (a tool card, an approved request, a notification). The preview is made-up content and pure decoration: `aria-hidden`, and hidden on phones.
- "How it works" has numbered cards with a gradient icon tile. The big number is decoration: the ordered list already gives the step.
- A closing call-to-action band for visitors ("Got a drill gathering dust?"). Its paragraph is `brand-100` on `brand-700` and darker (5.4:1 or more).

**How it was checked**

- **Mobile:** every screen measured at 375 px wide, none scrolls sideways. The menu was opened, used and closed by script.
- **Keyboard:** Tab through the header and the chips. Every stop shows an outline. The chips show it on their label, and tool cards on the whole card.
- **Reduced motion:** a card's transition drops from 0.2 s to 0.00001 s.
- **Contrast:** every new text pair computed against WCAG AA (lowest: `stone-500` category labels on white, 4.8:1).
- **Size:** client JavaScript unchanged at about 290 KiB gzipped. CSS went from about 6 to 9 KiB gzipped. Add the 27 KiB font file.

## 8k. Design v2 on every screen: clickable cards

`🧪 Implemented & tested` (M7.5). The browser tests pass without a change (see "How it was checked" below for the one that needs local setup).

M7.5 brings the v2 pieces of §8j to the screens M7.4 did not touch. Frontend only again: no Convex function, schema or contract, and no new npm package.

**Whole-card links next to buttons**

Loan cards (My requests, Incoming, Admin's All loans), listing cards (My listings) and Admin's listing cards now open the tool when you click anywhere on them, like the All tools cards. The difficulty is that these cards also hold buttons (Approve, Mark returned, Edit, Archive, Remove listing), and a button inside a link is invalid HTML.

- **The link is only the title.** `stretchedLinkClass` (in `components/ui/styles.ts`) gives the title link an `::after` that covers the whole card, which is `relative`. The link's accessible name stays the tool name, so a screen reader hears "Tourne vis, link", not the whole card's text.
- **Buttons sit above it.** The buttons (and the edit form and error messages) are wrapped in an element with `relative`. Positioned elements paint in page order, so a positioned wrapper that comes after the link paints above its `::after` and gets the clicks. No `z-index` is needed.
- **The focus ring follows the link only.** `interactiveCardClass` used `focus-within`, which would also ring the whole card when one of its buttons has focus. It now uses `has-[a:focus-visible]`: the card shows the ring when its link has keyboard focus, and a focused button shows its own ring. A mouse click no longer leaves a ring on the card either.
- **Editing a listing** turns the stretched link off (the form would sit under it) and makes the card span the whole row, because the form needs the width.
- `CardArrow` (the round arrow that fills on hover) is shared by every clickable card. It is decoration (`aria-hidden`): the title link names the target.

**Screen by screen**

- **Loan cards:** the tool name is the title, with "Asked by…" or "Lent by…" under it and the status badge on the right. The dates are in bold. The lender's buttons sit in the footer with the arrow.
- **Listing cards** use the same cover as the All tools cards, with the availability badge (or "Archived") in its corner. An archived tool's cover is greyed out (`muted`), on top of the word "Archived".
- **Section headings** on every screen use `sectionTitleClass` and `sectionHelpClass`. The item count is a small pill (`CountBadge`). Its parentheses are visually hidden but read aloud, so the heading's name stays "Lent out (2)".
- **Notifications:** a larger tinted icon tile, the kind as the title and the time on the right with a clock icon.
- **Admin:** the four jump links are pills with icons. Users get an initial avatar (decoration, `aria-hidden`: the name is written next to it). The Automation block's two lists get a heading with an icon tile, and their cards sit in two columns on wide screens.
- **Tool page:** a large category cover on the left of the header (on top on phones). The request form is sticky on wide screens, so it stays in view next to a long description, and its button spans the card. Booked dates are amber pills; "no bookings yet" is a green note.
- **Sign-in gate, error page and 404 page:** an icon tile, a bigger heading and the same buttons. The 404 page says "Error 404" above its heading.

**How it was checked**

- **Screenshots** of My requests, Incoming, My listings (also while editing), Notifications, a tool page and the 404 page, at 1280 px and 390 px wide, signed in as the fictional demo users. Nothing scrolls sideways on phones.
- **Click targets,** by script: on a listing card, the point in the middle of the cover and of the body is the title link, and the point on a button is the button. A click on the card body opens the tool. A click on "Mark returned" opens its dialog without leaving the page, and Cancel closes it.
- **Keyboard:** with the focus on a card's title link, the whole card shows its outline. On a button, only the button does.
- **Not seen:** the Admin screens. No fictional demo user is an admin in the local data, so they were not screenshotted. They use the same loan card, the same shared classes and the same `stretchedLinkClass` pattern as the screens above.
- **Size:** client JavaScript still about 292 KiB gzipped. CSS went from about 9 to 10 KiB gzipped.

---

## 9. Automation part 1: the outbox

`🧪 Implemented & tested` (rows in M2.2, delivery, retries, recovery and replay in M4.2). `🔌 Verified end-to-end` against the real n8n 3.7.6 for the happy path.

**The problem:**

- When a loan is approved, we want n8n to notify the borrower. But a mutation **cannot call the internet**.
- And even if it could, what if n8n is down at that moment? We must not lose the notification, and we must not roll back the approval because of it.

**The solution is the transactional outbox pattern:**

1. In the **same mutation** that approves the loan, we also **insert a row** in `automationEvents`:
   - `{ eventId: "loan.approved:<loanId>", state: "pending", recipientId: borrowerId, … }`
   - We also **schedule** the internal action `deliverEvent`, with `ctx.scheduler.runAfter(0, …)`. A scheduled function only exists if the mutation commits, so there is no job for a change that was rolled back.
2. Because it is one transaction, it is impossible to get an approved loan without its event, or an event without its approved loan. Both are written by one helper, `insertOutboxEvent` in `convex/lib/outbox.ts`, which every transition calls.
3. `deliverEvent` runs a moment later, outside the transaction (`convex/outbox.ts`):
   - It **claims** the event with the mutation `claimEvent`: state `sending`, a 60-second lease, `attempts + 1`. Only a `pending` event that is due can be claimed, so if two runs start for the same event (a retry and a recovery job), one of them finds `sending` and stops. This is what prevents a double send.
   - It builds the body from the loan (tool name and dates only, plus opaque IDs), signs it, and POSTs it to n8n with a 40-second timeout.
   - It then reports the outcome with the mutation `recordAttempt`.
4. When n8n has written the notification back (Workflow A, §11), **that write-back** makes the event `delivered`. The HTTP answer is not what counts: if n8n answered `200` without writing back, Convex treats it as a failure (`ack_missing`) and retries.
5. If the HTTP call fails in a way that may pass, the event goes back to `pending` with a later `nextAttemptAt` (backoff: 30 s, 2 min, 8 min, 32 min, each ±20 %), and a new job is scheduled for that time. After 5 attempts it becomes `failed`, which an admin can replay (§13).
   - **Retried:** no answer (network error, timeout), `408`, `429`, any `5xx`.
   - **Not retried:** any other status. A `401` or `400` means the request itself is wrong, so sending it again changes nothing.
6. **If nothing is configured,** `deliverEvent` stops before claiming. The app works without n8n, the rows stay `pending`, and they are delivered as soon as `LENDLOOP_TO_N8N_SECRET` and `N8N_REQUEST_EVENTS_WEBHOOK_URL` are set.

**Why a cron too:** a scheduled *action* runs at most once. If the Convex process dies between the claim and the report, nothing would ever touch that event again. So `recoverOutbox` runs every 5 minutes (`convex/crons.ts`) and does two things, at most 50 events each:

- an event stuck in `sending` whose lease has run out is treated like a failed attempt (back to `pending` with a backoff, or `failed` if it was the last attempt);
- an event in `pending` that is due gets a fresh job. It does not check whether a job already exists, because the claim makes a second job harmless.

**The pure rules** (backoff, which statuses are retried, the wire body, the fixed error sentences) live in `convex/lib/outboxRules.ts`, with no clock and no network, so `tests/unit/outboxRules.test.ts` covers them directly.

**Why the `eventId` is `<type>:<loanId>`:**

- Each loan can be approved only once, declined only once, and so on. The ID is therefore **naturally unique and deterministic**.
- Every retry of the same event carries the same ID, so the receiver can recognize duplicates.

---

## 10. Automation part 2: signing requests (HMAC v1)

`🧪 Implemented & tested` in both directions: the Convex endpoints (M4.1) and the Convex → n8n sender plus Workflow A's verification (M4.2). The raw-bytes question for n8n was answered by the M1.2 spike, see section 14

**The problem:**

- The n8n webhook URL and the Convex `/automation/*` URLs are reachable over the network.
- Without protection, anyone who learns a URL could fake a notification, or fetch the list of overdue loans.

**The solution:**

- Each side holds a **shared secret**, with one secret per direction.
- Every request carries a **signature** that only a holder of the secret can produce.

How a signature is made (sender side):

```text
1. bodyHash  = SHA-256 of the exact body bytes, written as hex
2. canonical = "v1\nPOST\n/automation/reminders\n1767250000\n9f2c…(nonce)\n" + bodyHash
3. signature = HMAC-SHA256(secret, canonical), written as hex
4. Send headers:
     X-LendLoop-Timestamp: 1767250000
     X-LendLoop-Nonce:     9f2c…
     X-LendLoop-Signature: v1=<signature>
```

How it is checked (receiver side), **before** the body is even parsed:

1. Is the body small enough (≤ 16 KiB)? Are all headers present?
2. Is the timestamp within 5 minutes of now? This stops an old captured request from being replayed later.
3. Recompute the signature from the received bytes and compare it **in constant time**.
   - A normal `===` compare stops at the first differing character, and the timing difference can leak information.
4. *(n8n → Convex only)* Has this nonce been seen before? If yes, it is a replay, and the request is rejected. Otherwise the nonce is stored.
5. Only now: parse the JSON, validate its fields, and do the work.

**Where it lives in the code (M4.1):**

| File | Role |
|---|---|
| `convex/lib/signing.ts` | The pure functions: build the canonical string, sign, verify. No clock, no environment variable, so the test vectors can pin everything |
| `convex/lib/automationBodies.ts` | One parser per endpoint. A body with a missing, extra or over-long field is rejected |
| `convex/http.ts` | The four routes. A shared `signedPost` helper runs the checks above in order, so no endpoint can forget one |
| `convex/automation.ts` | The `internal*` functions the routes call. Browsers cannot reach them |
| `tests/unit/signing.vectors.json` | Vectors made with `node:crypto`, independent of our code. Our Web Crypto code must agree with them |

A few details that are easy to miss:

- **Every failure looks the same.** A wrong secret, a stale timestamp, a missing header and a replayed nonce all give `401 {"error":"unauthorized"}`. A caller learns nothing about which check failed.
- **The size cap does not trust `Content-Length`.** The body is read in chunks and cut off at 16 KiB, so a sender who lies about the length still cannot make us buffer a huge body.
- **The path is written in the code, not read from the URL.** Each route signs its own logical path (for example `/automation/reminders`), because a proxy or tunnel may change the URL we see.
- **No secret configured means no access.** If `N8N_TO_LENDLOOP_SECRET` is unset, every call is a 401 (the server logs a one-line warning with no request data).
- **A bad signature does not use up the nonce.** The nonce is stored only after the signature is valid, and in the same mutation as the business write.
- **Old nonces are cleaned up.** A cron deletes expired rows every 30 minutes. They could no longer pass the freshness check, so the cron only keeps the table small.

Why each part exists:

| Part | Protects against |
|---|---|
| HMAC with a secret | Forged requests |
| Body hash inside the signature | Someone changing the body in transit |
| Method + path inside the signature | Re-using a valid signature on a different endpoint |
| Timestamp | Replaying an old request |
| Nonce | Replaying a fresh request within the 5-minute window |
| Separate secret per direction | A leak of one side's secret letting an attacker impersonate the other side |
| `v1=` prefix | Changing the algorithm later without ambiguity |

**On the n8n side** the same checks run in Workflow A's Code nodes (§11). n8n cannot use the Web Crypto code, so the snippets are written separately, and `tests/unit/workflowA.test.ts` runs them against the shared test vectors to prove the two implementations agree. n8n keeps no nonce store, so a replay inside the 5-minute window repeats the write-back, which is safe because the write-back is idempotent.

**Retries:**

- A retry is a **new transport attempt**, so it gets a **new nonce, timestamp and signature**.
- The **business ID** (`eventId`) stays the same. That is how duplicates are recognized.

---

## 11. Workflow A: request notifications, step by step

`🧪 Implemented & tested` (M4.2). `🔌 Verified end-to-end`: imported into n8n 3.7.6 and run through the real proxy, against the real local Convex for the happy path, and against a fake Convex that fails on purpose for the retry cases.

Example: a lender approves Bob's request for the cordless drill.

```mermaid
sequenceDiagram
    participant L as Lender (browser)
    participant CX as Convex
    participant N as n8n (Workflow A)
    L->>CX: loans.approve(loanId)
    CX->>CX: checks → loan.status = approved<br/>+ insert event "loan.approved:<loanId>" (pending)<br/>+ schedule deliverEvent — all in ONE transaction
    CX-->>L: OK (UI updates live)
    CX->>CX: deliverEvent: claim event (sending, attempt 1)
    CX->>N: POST /webhook/lendloop/request-events (signed)
    N->>N: verify signature, timestamp, schema
    N->>N: build message "Your request for Cordless drill (Jan 10 → Jan 12) was approved."
    N->>CX: POST /automation/notifications { eventId, message } (signed)
    CX->>CX: ONE mutation: nonce check → notification exists for eventId?<br/>no → insert notification (recipient = event.recipientId) + event = delivered
    CX-->>N: 200 { status: "delivered" }
    N-->>CX: 200 (reply to the original webhook)
    Note over L,CX: Bob sees the notification appear on his Notifications page
```

**What the workflow does, node by node** (`n8n/workflows/workflow-a-request-notifications.json`):

| Step | Nodes | What happens |
|---|---|---|
| 1. Receive | Webhook | POST on `lendloop/request-events`, with **Raw Body** on so the exact bytes are kept. The answer is sent later by a *Respond to Webhook* node, not automatically |
| 2. Verify | Hash raw body → Build canonical → HMAC inbound → Verify signature → Authorized? | The canonical string is built from the headers and the body hash. The Crypto node signs it with the credential *LendLoop inbound verify* (the Code node never sees the secret). The check order is size (`413`), then headers, freshness and signature (all `401`). A failure goes to *Respond rejected* and nothing else runs |
| 3. Validate | Parse event → Valid? | Exact keys, bounded strings, known type, `eventId` starting with the type. Otherwise `400`. The **message text is composed here** from the type and template. The recipient is never read |
| 4. Write back | Config → Prepare write-back → HMAC outbound → Write back | Builds the body as a string, hashes and signs it (credential *LendLoop outbound sign*), and POSTs those same bytes to `/automation/notifications`. The Convex base URL is set in the *Config* node |
| 5. Decide | Classify answer → Route | `delivered` or `duplicate` is success. `408`, `429`, `5xx` and "no answer" are retried. Anything else is final |
| 6a. Success | Respond delivered | Answers Convex `200 {"status":…}`, only now |
| 6b. Retry | Wait before retry → back to Prepare write-back | Waits 2 s, 4 s, then 8 s. Prepare runs again, so the retry gets a **new nonce, timestamp and signature**, and the same `eventId`. This is the loop's whole point: a reused nonce would be rejected as a replay |
| 6c. Give up | Respond 503 (retries used up) or Respond 422 (rejected) → Stop and Error | Convex is told, then the execution is marked failed, which is what triggers the error workflow (§13) |

Three details that are easy to get wrong:

- **The signed bytes are the sent bytes.** The body string is built once, hashed, and passed to the HTTP node as a *raw* body. If the node re-serialized it, the bytes would differ from the signed bytes and Convex would answer `401`.
- **The HTTP node never throws on a status code** ("Never Error" plus "full response"), so the workflow can branch on it. A dropped connection still throws, so that node is set to continue on error, and the *Classify* node reads "no status code" as a network error.
- **The 40-second Convex timeout** is deliberately longer than this workflow's worst case (4 tries of 5 s plus 14 s of waiting). Otherwise Convex would give up on runs that were about to succeed.

**Loading it:** `node scripts/setup-n8n.mjs` reads the two secrets from `.env.convex`, creates the two Crypto credentials in n8n with fixed IDs (the workflows refer to them by those IDs), imports Workflow A, Workflow B and the error workflow, publishes all three and restarts n8n. Secrets are never stored in the repository: the exported JSON only holds the credential names and IDs, and a test checks that.

**How it was tested:** the Code nodes are unit-tested from the JSON file itself (`tests/unit/workflowA.test.ts`). The whole workflow is exercised by `node n8n/check-workflow-a.mjs`, which starts a fake Convex on your machine and makes it answer `503`, `429`, `404`, `401` and a dropped connection, while sending tampered, stale, unsigned and oversized requests to n8n. It checks the number of write-backs, that every nonce is different, and that the `eventId` never changes.

What the webhook payload contains, and why it stays so small:

- `eventId`, `type` and `occurredAt`.
- Opaque references `loanRef` and `recipientRef`: database IDs, meaningless outside Convex.
- `toolName`, `startDate` and `endDate`, the only things needed to write the message.
- **No names, emails, descriptions or full records.** If n8n's execution logs leak, they reveal almost nothing.

**Recipients:**

| Event | Recipient |
|---|---|
| `loan.requested` | The lender |
| `loan.approved`, `loan.declined`, `loan.returned` | The borrower |

The recipient is decided **by Convex** when the event is created, and stored on the event. n8n cannot change it.

**Duplicates:**

- Suppose n8n's reply to Convex is lost, and Convex re-sends the same event.
- n8n writes back again with the same `eventId`. Convex finds the existing notification and answers `duplicate`.
- **No second notification is created.**

**Out-of-order delivery:**

- Each notification describes one past event, and the UI shows the loan's **current** status next to it.
- So a late "request received" never overwrites "approved".

> **What "exactly once" honestly means here:**
> - *Recording* a notification is exactly-once per `eventId`, guaranteed by a unique-key check inside one transaction.
> - The *HTTP calls* are at-least-once: they may be repeated.
> - With a real email provider, a repeated call could send a second email, unless the provider supports idempotency keys. That is why we chose a mock channel stored in Convex.

---

## 12. Workflow B: daily overdue reminders, step by step

`🧪 Implemented & tested` (M4.3). `🔌 Verified end-to-end`: imported into n8n 3.7.6 and run by `n8n execute` against a fake Convex that fails on purpose (`node n8n/check-workflow-b.mjs`). The Convex side (the two endpoints) was built and tested in M4.1.

```mermaid
sequenceDiagram
    participant S as n8n Schedule (07:00 UTC)
    participant CX as Convex
    S->>CX: POST /automation/overdue/list { cursor: null, limit: 50 } (signed)
    CX-->>S: { asOf: "2027-01-15", items: [{ loanRef, toolName, endDate, daysOverdue }], nextCursor }
    Note over S: repeats with nextCursor until it is null
    loop for each loan, 10 at a time
        S->>CX: POST /automation/reminders { loanRef, message } (signed)
        CX->>CX: ONE mutation: still approved & unreturned & overdue?<br/>key = overdue:<loanId>:2027-01-15 exists?
        CX-->>S: recorded | duplicate | skipped(not_overdue)
    end
```

**What the workflow does, node by node** (`n8n/workflows/workflow-b-overdue-reminders.json`):

| Step | Nodes | What happens |
|---|---|---|
| 1. Start | Every day at 07:00 UTC, or Run now (manual test) → Config | Two ways in, one path. *Config* holds the Convex URL, like in Workflow A |
| 2. Fetch a page | Prepare list → HMAC outbound (list) → Fetch overdue → Classify list answer → Route list | Same signing pattern as Workflow A: the body is built as a string, hashed and signed, and sent as-is, with a new nonce on every attempt. A page is `ok` only if it has the right shape. `408`, `429`, `5xx` and network errors are retried (2 s, 4 s, 8 s). Anything else stops the run |
| 3. Next page? | Collect page → More pages? | Adds the page to a list. While Convex gives a `nextCursor`, it goes back to step 2 with that cursor |
| 4. One item per loan | Build reminders | The text is composed here: `Reminder: Cordless drill was due back on 2027-01-12. It is 3 days overdue.` No overdue loan means no item, so nothing else runs |
| 5. Write back, 10 at a time | Loop Over Items → Prepare reminder → HMAC outbound (reminders) → Write reminder → Classify reminder answers → Retry? | Each loan gets its **own** signed request. `recorded`, `duplicate` and `skipped` are all normal. A loan that got a `503` goes through *Wait before retry* and back to *Prepare reminder*, while the others are already done. Anything else (a `400`, for example) is final |
| 6. Finish | Summarize → Any failed? → Fail: reminders failed | Counts the verdicts. If at least one loan failed, the run ends with one error: `1 of 3 reminders failed` |

Three things worth understanding:

- **One loan failing does not stop the others.** If *Stop and Error* sat next to each failed loan, the first failure would abort the rest of the batch and some borrowers would never be reminded. Instead, failed loans are marked and sent back to the loop, and the run fails **once at the end**. That also means the error workflow fires once per run, not once per loan.
- **Answer *i* belongs to request *i*.** After the HTTP node, *Classify reminder answers* looks at the loans that were sent and the answers received side by side. The HTTP node answers in the order it was given, so the same position means the same loan. A unit test and the check script (one loan out of three failing) cover this.
- **Batches of 10 limit the load.** At most 10 requests are in flight, which the check script measures with a slow fake Convex.

**Rules that keep it safe to repeat:**

- **One reminder per loan per UTC day.**
  - The key `overdue:<loanId>:<today>` is computed by Convex.
  - Running the workflow twice the same day, or retrying, returns `duplicate` and creates nothing new.
  - So the answer to a half-failed run is simply to run it again: the loans that were done answer `duplicate`.
- **Re-checking right before writing:**
  - The lender might confirm the return *between* the fetch and the write-back.
  - The reminder mutation re-reads the loan. If it is no longer overdue, it answers `skipped`.
  - Because mutations are serializable, there is no in-between moment where both could be true.
- **Pagination:** the list is bounded (`limit ≤ 100`; the workflow asks for 50) and returns a cursor, so a large backlog is processed page by page.
- **Manual test path:** the workflow also has a Manual Trigger, so you can run it now instead of waiting for 07:00. A manual run from the editor does not fire the error workflow (see §13).

**How it was tested:** the Code nodes are unit-tested from the JSON files (`tests/unit/workflowB.test.ts`), including that signed bodies pass Convex's own verification and parsers. `node n8n/check-workflow-b.mjs` runs the whole workflow in the real n8n against a fake Convex: no overdue loan, two pages, duplicate and skipped answers, one loan failing twice then recovering, a dropped connection, one loan failing for good, a rejected reminder, an unavailable and a rejected list. The "duplicate run creates nothing" and "returned between fetch and write-back" rules live in Convex, so they are tested there (`tests/convex/automationHttp.test.ts`), not in n8n.

---

## 13. When things go wrong: retries, recovery, the error workflow and replay

`🧪 Implemented & tested` (M4.2 and M4.3), `🔌 Verified end-to-end` against the real n8n 3.7.6. The **Automation** block of the admin page (M5.3, §8f) lists the `failed` events with a Replay button, and the error-workflow reports from the `workflowFailures` table. The screen is checked by hand, and its two queries have RBAC tests.

| Failure | What happens |
|---|---|
| n8n is down or times out (Convex → n8n) | The event goes back to `pending` with backoff and is retried with the **same `eventId`**. After 5 attempts it becomes `failed` |
| n8n answers 401/400 (bad signature or schema) | **Not retried**, since retrying would never help. It becomes `failed` immediately, with a sanitized error |
| The Convex action crashes mid-send | The event stays `sending` until its lease expires. The **recovery cron** (every 5 min) puts it back to `pending` |
| Convex is down when n8n writes back | n8n retries 3 times (2 s, 4 s, 8 s), then fails and answers 5xx to Convex. Convex then retries the whole event later |
| n8n gets a 4xx from Convex | It stops immediately (not retryable) and the **error workflow** fires |
| One loan's reminder keeps failing (Workflow B) | Only that loan is retried. The others are written. The run fails once at the end, and the error workflow fires |
| Any published n8n workflow fails | The **error workflow** posts a sanitized summary (workflow name, execution ID, failed node, short message) to `/automation/workflow-failures`. It is stored in the `workflowFailures` table |
| An event ended in `failed` | It shows in the admin Automation block, where the **Replay** button calls `admin.replayEvent`: it goes back to `pending` with attempts reset and the **same `eventId`**, so the write-back stays idempotent |

**The error workflow, step by step** (`n8n/workflows/error-workflow.json`):

1. **Error Trigger** receives n8n's description of the failed execution.
2. **Sanitize** keeps four short fields and nothing else: workflow name, execution ID, last node and message. It never reads the stack trace or the data of the execution, masks links as `[url]` and cuts every field to the bound Convex checks. An empty field becomes `unknown`.
3. **Prepare report → HMAC → Send report** sign and send it like any other call, with the same retry rule (a new nonce on each try).
4. If even that fails, the error workflow stops with its own error, which stays visible in n8n's execution list. There is no third level.

**How it is linked:** Workflows A and B name it in their settings (`errorWorkflow: lendloopErrorFlow1`). The workflow IDs are fixed, so the link survives the import. n8n only runs an error workflow that is **published**, so `scripts/setup-n8n.mjs` publishes it (without that, n8n logs "not active and cannot be executed" and no report is sent).

**Demonstrating failures:**

- n8n's Error Trigger does **not** fire for manual "test" executions in the editor.
- So the check scripts use production-style runs: Workflow A through its real webhook, Workflow B through `n8n execute`, which counts as a production run.
- The failures come from a **fake Convex** that the script starts and makes answer `503`, `400`, `401` or drop the connection. Nothing in the real Convex code can be made to fail on demand, so there is no switch to leave on by mistake.
- One limit: `n8n execute` ends its process when the main run ends, so a pending retry *inside the error workflow* is cut short. That retry is therefore shown with Workflow A, which runs in the long-lived n8n.

---

## 14. Local setup: what runs where and how they reach each other

`🔌 Verified end-to-end` (M1.2: the Compose stack and the spike run on a real Docker host)

We chose a **local Convex deployment**, so everything runs on your machine. The first `npx convex dev` asks where to run; choosing "Start without an account (run Convex locally)" writes `CONVEX_DEPLOYMENT`, `NEXT_PUBLIC_CONVEX_URL` and `NEXT_PUBLIC_CONVEX_SITE_URL` to `.env.local`. After that, `npm run dev` starts the local backend, pushes the functions on every save, and starts Next.js alongside (`convex dev --start 'next dev'`).

| Process | Where | Address |
|---|---|---|
| Next.js dev server | Host | `http://localhost:3000` |
| Convex local backend (client API) | Host (started by `npm run dev`, which runs `convex dev`) | `http://127.0.0.1:3210` |
| Convex HTTP actions (`/automation/*`) | Host | `http://127.0.0.1:3211` |
| n8n editor | Docker (`n8n`), published on localhost only | `http://127.0.0.1:5678` |
| Webhook-only proxy → n8n | Docker (`proxy`, Caddy) | `http://127.0.0.1:5680/webhook/lendloop/*` |
| n8n task runners (Code-node sandbox) | Docker (`runners`) | internal only |

Start and stop the automation stack with `docker compose up -d` and `docker compose down`. Workflows and credentials are kept in the `n8n_data` volume, so they survive a restart.

Connections:

- **Browser → Convex:** WebSocket to `127.0.0.1:3210`.
- **Convex → n8n:** the Convex backend runs on the host and calls `http://127.0.0.1:5680/webhook/lendloop/request-events`, the proxy that forwards **only** webhook paths. The n8n editor is never on the webhook path.
- **n8n → Convex:** from inside Docker, "localhost" means the container itself, so n8n reaches the host through `host.docker.internal`. Compose maps that name to the host with `extra_hosts: host-gateway`.
  - **Verified:** the Convex local backend listens on `0.0.0.0` (ports 3210 and 3211), so the container reaches it. A request from the n8n container to `http://host.docker.internal:3211/` got Convex's own 404 answer.
  - **The trap:** a server bound only to `127.0.0.1` on the host is **not** reachable from a container. So if you ever replace the Convex backend by something else, check that it listens on `0.0.0.0`. The spike script tests both bindings.
  - No forwarding sidecar and no host networking are needed.

### What the M1.2 spike proved

The spike lives in `n8n/spike/`. It imports a throwaway workflow (Webhook with **Raw Body** → Crypto hash → Code → Crypto HMAC → Code with `timingSafeEqual`) and sends fixed requests through the proxy. Run it with `node n8n/spike/run-spike.mjs` while the stack is up. Results:

| Question | Answer |
|---|---|
| Does Raw Body give the exact bytes that were sent? | **Yes.** They are in the item's `binary.data.data` (base64). Checked on compact JSON, CRLF and trailing newline, duplicate keys, composed and decomposed `é`, emoji, number forms such as `1.0` and `1e3`, an empty object and a 16 KiB body |
| Does the Crypto node's SHA-256 of the raw body match `crypto.subtle`? | **Yes**, for every case above |
| Does the Crypto-node HMAC (secret from a Crypto credential) match the Web Crypto HMAC? | **Yes.** So the fallback in the plan's risk table is not needed |
| Is the compare constant-time? | **Yes.** The Code node can `require('crypto')` for `timingSafeEqual`, because `n8n/runners/n8n-task-runners.json` allows only that built-in |
| Are bad signatures rejected? | **Yes.** A body changed by one byte, a wrong secret, a missing header and uppercase hex all give `match: false` |
| What happens to a body that is not valid JSON? | n8n answers **422** before the workflow runs, so it never reaches the signature check. Nothing is processed, so this is harmless |
| Does the proxy hide everything else? | **Yes.** `GET` on the webhook path, `/`, and `/rest/*` all return 404 |

Two details to remember when writing the real workflows:

- The request **path is not in the Webhook node's output**, so the workflow holds it as a constant when it builds the canonical string. It is fixed per workflow anyway.
- A Code node cannot read the secret: it lives in the Crypto credential, and `$env` stays blocked. Only the Crypto node can use it.

---

## 15. Where secrets and configuration live

`🧪 Implemented & tested` (the gitleaks scan runs in CI)

| Value | Secret? | Lives in |
|---|---|---|
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | No (public by design) | `.env.local` |
| `CLERK_SECRET_KEY` | **Yes** | `.env.local` (gitignored). Used by Clerk's server code in Next.js only |
| `CONVEX_DEPLOYMENT` | No | `.env.local` (written by `npx convex dev`). Tells the CLI which deployment to use |
| `NEXT_PUBLIC_CONVEX_URL` | No | `.env.local` (written by `npx convex dev`) |
| `NEXT_PUBLIC_CONVEX_SITE_URL` | No | `.env.local` (written by `npx convex dev`). Base URL of HTTP actions |
| `CLERK_FRONTEND_API_URL` | No | Convex env var, declared in `convex/convex.config.ts` |
| `N8N_REQUEST_EVENTS_WEBHOOK_URL` | No | Convex env var (declared optional in `convex/convex.config.ts`) |
| `LENDLOOP_TO_N8N_SECRET` | **Yes** | Convex env var + n8n Crypto credential *LendLoop inbound verify*. Both are set from `.env.convex` |
| `N8N_TO_LENDLOOP_SECRET` | **Yes** | Convex env var + n8n Crypto credential *LendLoop outbound sign*. Both are set from `.env.convex` |
| `N8N_ENCRYPTION_KEY`, `N8N_RUNNERS_AUTH_TOKEN` | **Yes** | `.env` for Docker Compose (gitignored) |

Rules:

- Anything starting with `NEXT_PUBLIC_` is bundled into the browser JavaScript, so it is **never** used for a secret.
- Exported n8n workflow JSON contains credential *references*, never values. The CI secret scan (see "Automated checks" below) reads those exports like any other committed file, so a real key in one is reported. It finds known key formats and secret-looking assignments, so it backs up the rule and does not replace reviewing the diff.
- The GitHub repository is **public**, so `.env.example` holds placeholders only.

The final list, with exact names and where each one is set, is in the README ("Environment variables").

### Automated checks (CI)

`🧪 Implemented & tested` (M5.1a). The workflow is `.github/workflows/ci.yml`. It runs on every pull request and on every push to `main`, with a read-only token and **no secrets**, so a pull request from a fork runs the same way.

- **`checks` job:** `npm ci`, lint, typecheck, `npm test`, then `npm run build`. The build needs two public values to exist (`NEXT_PUBLIC_CONVEX_URL` and `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`). CI gives it placeholders that point at nothing. Convex and Clerk are not called during the build.
- **`secret-scan` job:** `npm run scan:secrets` runs [gitleaks](https://github.com/gitleaks/gitleaks) over the whole Git history (the checkout uses `fetch-depth: 0`), which includes the n8n workflow exports and `.env.example`. The version and the SHA-256 of the download are pinned in `scripts/scan-secrets.sh`, so the local run and CI use the same binary. Findings are printed redacted, because the CI log of a public repository is public.
- **The allowlist** (`.gitleaks.toml`) has one narrow rule. Code that *reads* a secret from an env object (`secret = env.N8N_TO_LENDLOOP_SECRET`) looks like an assignment to the default `generic-api-key` rule, so that exact shape is ignored. A literal value assigned to a variable is still reported.
- **`.gitleaksignore`** lists one reviewed finding by fingerprint: the first push of `ci.yml` used a fake Clerk key as the build placeholder. History is not rewritten, so that commit stays and the finding is acknowledged. CI now uses the `.env.example` placeholder, which the scan does not flag.
- GitHub actions are pinned to a commit SHA, with the tag in a comment.

### Browser tests (Playwright)

`🧪 Implemented & tested` (M5.1b). The tests in `e2e/` open a real Chromium browser against the running app, which checks what no unit test can: that the pages render, that the sign-in gates hold, and that a whole loan works through the screens.

**Which tests run is decided by what the environment has.** `e2e/support/env.ts` checks for real Clerk keys (not the `replace_me` placeholders) and for the three demo emails. A test that cannot run is *skipped*, so it is never reported as passed.

| File | What it checks | Needs |
|---|---|---|
| `public.spec.ts` | The landing page heading and the "Available tools" section, the skip link as first tab stop, no private navigation for an anonymous visitor | Nothing. **CI runs it** |
| `signed-out.spec.ts` | Every private page (`/tools`, `/listings`, `/requests`, `/incoming`, `/notifications`, `/admin`) says "Sign in to see this page." | Real Clerk keys |
| `loan-flow.spec.ts` | The lender lists a tool, the borrower requests it, the lender approves, the borrower sees "Approved" and the outbox row, then the lender marks it returned and archives it | Real keys and the demo emails |
| `admin-access.spec.ts` | A regular user has no Admin link and is refused on `/admin`. An admin sees the screens | Real keys and the demo emails |

**Signing in without a password.** `@clerk/testing` calls Clerk's backend with `CLERK_SECRET_KEY` and asks for a one-time *sign-in ticket* for the user's email. The browser then signs in with that ticket, so no password is stored in the tests. A Clerk *testing token* lets these requests past Clerk's bot protection. Each role gets its own browser context, so the lender and the borrower never share cookies.

**Why CI only runs the public tests.** The `e2e-public` job builds the app with placeholders and starts it with `next start`. There is no Convex backend and no Clerk instance, so the page can only show what it renders by itself: the heading, the skip link and the tool list's loading state. Clerk's middleware refuses a malformed key, and a `pk_test_` key makes it redirect to the Clerk domain for a handshake. So the job builds a well-formed `pk_live_` key at run time from a reserved `.test` domain, which never resolves. It is not a secret and it is not written in the repository. Authenticated flows in CI would need real Clerk keys as repository secrets, and the repository is public, so they stay a local check.

**What these tests do not replace.** The browser hides buttons, and that is UX. That a stranger cannot approve someone else's loan, or call `admin.*`, is proved by the Convex tests in `npm test`.

### Security review (M5.2)

`🧪 Implemented & tested` (M5.2). One pass over everything a browser or n8n can reach, against the rules in `AGENTS.md` §4. This is what was checked, what was changed, and what was left on purpose.

**What was checked, and the result**

| Area | Result |
|---|---|
| The 26 public Convex functions | Each one starts with `requireUser`, `requireAdmin`, `requireToolOwner` or `requireLender`, except `tools.listPublicAvailable` (name and category only) and `users.current` (null when signed out). None takes a user ID, role or recipient from the client. Arguments use `v.*` validators, and text fields have length bounds |
| Projections | Every query returns an explicit view (`loanView`, `toolView`, small objects). No raw document leaves Convex, and no view carries a token identifier or an email |
| Automation-only functions | All of `automation.*`, `outbox.*`, `users.bootstrapAdmin` and `seed.run` are `internal*`, so no browser can call them |
| `/automation/*` endpoints | Size cap, then the HMAC check, then JSON parsing. The check is constant-time (`crypto.subtle.verify`). Every failure answers the same 401. A missing secret fails closed. Nonces are recorded in the same mutation as the write |
| Logging | Two `console.error` calls exist, and both print a fixed sentence with no data |
| Secrets | `NEXT_PUBLIC_*` holds only the Clerk publishable key and the Convex URLs. `.env.example` has placeholders. The gitleaks scan of the Git history, the workflow exports included, is clean |
| Cross-site scripting | No `dangerouslySetInnerHTML` anywhere. React escapes tool names and descriptions |
| n8n exposure | The editor and the proxy listen on `127.0.0.1`. The proxy answers 404 to anything but `POST /webhook/lendloop/*` |

**What changed in this item**

- **Security headers** on every page (`lib/securityHeaders.ts`, wired in `next.config.ts`). Before, the app sent none, so another site could put it in an `<iframe>` (clickjacking). The Playwright test `public.spec.ts` checks them on a production build in CI.
- **`admin.replayEvent`** now rejects an empty or over-long event ID (`INVALID_INPUT`). It already needed an admin, but every argument is bounded.
- **A guard test for the public surface** (`publicSurface.test.ts`). It reads the `isPublic` flag Convex puts on each registered function, and compares the list with the reviewed one. Adding a public function without a review fails `npm test`. The same file calls every private function signed out, with a token and no `users` row, and as a plain user for `admin.*`.

**What was left, and why**

| Finding | Decision |
|---|---|
| `npm audit` reports four `ws` advisories (denial of service), reached through `convex` 1.52.0. `ws` is the Node WebSocket client. This app never runs a Convex client in Node: the browser uses its own WebSocket, and the signed endpoints are plain HTTP actions | Not fixed here. The suggested fix is a *downgrade* of `convex`, and a dependency change is its own work item (`AGENTS.md` §4). To propose again when Convex ships a fixed `ws` |
| No `script-src` in the Content-Security-Policy | A strict one needs a per-request nonce, which makes every page render on demand, and it has to be tuned against Clerk's scripts. Left as a production step |
| `proxy.ts` protects no route | By design. The pages are client-rendered and Convex refuses the data, so a signed-out visitor sees "Sign in to see this page" and nothing else |
| A user can create any number of tools | Lists are capped at 100 rows, so this cannot break a page, but one user could fill the list. A per-user cap or rate limit is a production control (see `architecture.md` §5) |

---

## 16. Glossary

| Term | Meaning |
|---|---|
| **JWT** | JSON Web Token: a signed piece of JSON that proves identity. Clerk signs it, and Convex verifies it with Clerk's public key |
| **tokenIdentifier** | A stable, unique ID for a user across issuers (`<issuer>\|<clerk user id>`) |
| **RBAC** | Role-based access control (`user` vs `admin`) |
| **IDOR / BOLA** | Insecure direct object reference / broken object-level authorization: accessing someone else's data by changing an ID |
| **Mass assignment** | A client sneaking extra fields (like `role: "admin"`) into an update |
| **OCC** | Optimistic concurrency control: run without locks, then detect conflicts at commit and retry |
| **Outbox** | A table of "things to send", written in the same transaction as the business change, then delivered asynchronously |
| **Idempotency key** | A unique key for an operation, so repeating it has no extra effect |
| **HMAC** | Hash-based message authentication code: a signature made with a shared secret |
| **Nonce** | A random value used once, to detect replayed requests |
| **Lease** | A time-limited claim on work. If the worker dies, the lease expires and the work can be retried |
| **Backoff** | Waiting longer between successive retries |
| **Projection** | Choosing exactly which fields a query returns |
