# Demo script

A walkthrough of LendLoop of about 15 minutes. It shows each requirement of the assignment once, in the order a reviewer would look for it. Every step says what to click and what you should see.

## Before you start

Follow the README ("Local setup" and "Automation stack") until these are true:

- `npm run dev` is running, and <http://localhost:3000> opens.
- `docker compose up -d` is running, and `node scripts/setup-n8n.mjs` has loaded the three workflows (wait about 30 seconds after it).
- Three Clerk demo users exist (`lender-demo`, `borrower-demo`, `admin-demo`, see the README, "Try the vertical slice"). `admin-demo` has been made an admin (README, "Local setup", step 6).
- Optional: `npx convex run seed:run` loads three fictional neighbors (Ada, Bob, Cara), seven tools and five loans, one of them overdue. These neighbors cannot sign in, so they only fill the lists.

Use two browser profiles, or one normal window and one private window, so you can stay signed in as two people at once.

## 1. The public page (visitor)

1. Open <http://localhost:3000> signed out.
2. You see the available tools with a **name and a category only**. No owner, no description, no dates.
3. The header has no private links. Open <http://localhost:3000/requests> directly: it says "Sign in to see this page."

*Point out:* this is the one public query. Everything else is refused by Convex, not hidden by the UI.

## 2. List a tool (lender)

1. Sign in as `lender-demo` (the verification code is `424242`).
2. Open **My listings**, and use **List a tool** to add a tool (for example "Post hole digger", category Hand tools). Try an empty name first: the form shows an error message and does not send anything.
3. The tool appears under "Your tools", and on **All tools**.

## 3. Request a loan (borrower)

1. In the other window, sign in as `borrower-demo` and open **All tools**. Filter by category, and open the tool.
2. In the form, pick a start date in the past, then **Send request**. The form says "The start date cannot be in the past." Pick future dates, and **Send request** again.
3. Open **My requests**. The loan is "Pending", shown with text and an icon.
4. Open the same tool as `lender-demo`: the page says "You cannot borrow your own tool."

## 4. Approve, and watch the automation

1. As `lender-demo`, open **Incoming**. The request is there. Click **Approve**, then confirm in the dialog (Cancel has the focus first, so a stray Enter does nothing).
2. As `borrower-demo`, open **Notifications**. Within a few seconds: "Your request for … was approved." That notification was written by n8n, not by the app.
3. In n8n (<http://127.0.0.1:5678>), open **Executions**. *LendLoop – Request notifications* ran once for each event (`loan.requested`, `loan.approved`).
4. On `/slice`, the same loan shows `outbox: loan.requested · delivered` and `outbox: loan.approved · delivered`.

*Point out:* the loan and its outbox row are written in one Convex transaction. If n8n is down, the loan still works, and the row waits.

## 5. Double booking is impossible

1. As `admin-demo` (a second borrower: one borrower cannot hold two pending requests on the same tool), request the **same dates** on the same tool. Admins can borrow like anyone else.
2. As `lender-demo`, open **Incoming**. Both requests are pending, and they may overlap. Approve one, then try to approve the other: it is refused, because the tool is already booked.

*Point out:* the check runs inside the approval mutation. Convex runs mutations as serializable transactions, so two approvals cannot both pass.

## 6. Failure, retry and replay

This is the part that needs the longest wait, so start it early, or do it from the shell with the check scripts (see 6b).

**6a. By hand (about 45 minutes in total, so prepare it before the demo)**

1. Stop n8n: `docker compose stop n8n`.
2. As `borrower-demo`, send a new request, and as `lender-demo` approve it. The outbox row stays `pending` (see it on `/slice`).
3. Start n8n again within the first minutes: `docker compose start n8n`. The next retry (30 s, 2 min, 8 min, 32 min) delivers it, and the borrower gets **one** notification. This is the retry.
4. For a terminal failure, leave n8n stopped until the five attempts are used (about 43 minutes). Then `docker compose start n8n`.
5. As `admin-demo`, open **Admin → Automation**. The event is listed under "Failed events" with its error. Click **Replay**. The row leaves the list, and the borrower gets one notification, with the **same event ID**, so nothing is written twice.

**6b. With the check scripts (a few minutes, no waiting)**

```sh
node n8n/check-workflow-a.mjs   # about a minute
node n8n/check-workflow-b.mjs   # a few minutes
```

Each prints `PASS` lines for the cases it proves: tampered, stale and oversized requests rejected, a 503 retried with a new nonce but the same event ID, a dropped connection retried, and the error workflow reporting a failed run.

## 7. Overdue reminders (Workflow B)

1. With the demo data loaded, one loan is overdue (Cara has Ada's extension ladder). The people in the demo data cannot sign in, so you read the result in the terminal. In n8n, open **LendLoop – Overdue reminders** and click **Execute workflow** (the *Run now (manual test)* path, so you do not wait for 07:00 UTC).
2. List the notifications: `npx convex data notifications`. One new row reads "Reminder: Extension ladder was due back on … N days overdue."
3. Run the workflow again and list them again. Nothing new appears: the key `overdue:<loanId>:<today>` makes it one reminder per loan per day.
4. The "returned between the fetch and the write-back" rule cannot be shown by hand. It lives in one Convex mutation and is tested in `tests/convex/automationHttp.test.ts`, and `node n8n/check-workflow-b.mjs` runs the whole workflow against a fake Convex.

*Point out:* a manual run does not trigger the error workflow. That is n8n's behavior, and why the failure demos use production-style runs.

## 8. Admin

1. As `admin-demo`, open **Admin**. The links under the title jump to its four blocks, and each block says in one line what it is for.
2. **All loans:** every loan, with a status filter. It is read-only: only the lender answers a request.
3. **Listings:** remove a listing. The dialog counts the pending requests, which are declined with the reason `listing_removed`. Approved loans stay, so the lender can still confirm the return.
4. **Users:** **Make trusted lender** on a user. The badge shows on their tools on **All tools**.
5. As a plain user, open `/admin`: "You are not allowed to see this page.", with a link back to All tools. That message is UX. The real check is that every `admin.*` function refuses a non-admin, which `npm test` proves.

## 9. Security proofs, in the terminal

```sh
npm test                         # 500+ tests: roles, IDOR, state machine, signing vectors, public surface
npm run scan:secrets             # Git history and workflow exports: no leaks
node scripts/signed-call.mjs /automation/overdue/list '{"version":1,"cursor":null,"limit":10}'            # 200
node scripts/signed-call.mjs /automation/overdue/list '{"version":1,"cursor":null,"limit":10}' --tamper   # 401
```

(`signed-call.mjs` needs the two exports described in the README, "Try the signed endpoints".)

## If something does not work

| Symptom | Likely cause |
|---|---|
| Outbox rows stay `pending` | n8n is not running, or the secrets were not loaded: re-run `npm run setup:convex-env` then `node scripts/setup-n8n.mjs` |
| `/automation/*` answers 401 | `N8N_TO_LENDLOOP_SECRET` differs between Convex and n8n: re-run `node scripts/setup-n8n.mjs` |
| Sign-in loops or "Sign in to see this page" after signing in | `CLERK_FRONTEND_API_URL` in `.env.convex` does not match your Clerk instance |
| No admin access | The admin role was not bootstrapped (README, "Local setup", step 6), or you signed in before your `users` row existed |
