import { clerkSetup } from "@clerk/testing/playwright";
import { expect, test, type Page } from "@playwright/test";
import { hasDemoUsers, hasLiveClerk, SKIP_REASON } from "./support/env";
import { signedInPage } from "./support/session";

// One story, told in order: the lender lists a tool, the borrower asks for it,
// the lender approves, and the borrower sees the result. It uses the three
// fictional demo users and a tool with a unique name, and it tidies up at the end.
test.describe("lending flow", () => {
  test.describe.configure({ mode: "serial" });
  test.skip(!hasLiveClerk || !hasDemoUsers, SKIP_REASON);

  const toolName = `E2E post hole digger ${Date.now()}`;
  let lender: Page;
  let borrower: Page;

  test.beforeAll(async ({ browser }) => {
    // Fetches a testing token, which lets the helper sign in past Clerk's bot protection.
    await clerkSetup();
    lender = await signedInPage(browser, "lender");
    borrower = await signedInPage(browser, "borrower");
  });

  test.afterAll(async () => {
    await lender?.context().close();
    await borrower?.context().close();
  });

  test("the lender lists a tool", async () => {
    await lender.goto("/listings");
    await lender.getByLabel("Name").fill(toolName);
    await lender.getByRole("button", { name: "List tool" }).click();
    await expect(lender.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
    await expect(lender.getByRole("heading", { level: 3, name: toolName })).toBeVisible();
  });

  test("the borrower sees it as available and requests it", async () => {
    await borrower.goto("/tools");
    await borrower.getByRole("link", { name: toolName }).click();
    await expect(borrower.getByRole("heading", { level: 1, name: toolName })).toBeVisible();

    await borrower.getByLabel("From").fill(isoDay(1));
    await borrower.getByLabel("To (included)").fill(isoDay(3));
    await borrower.getByRole("button", { name: "Send request" }).click();
    await expect(borrower.getByRole("status").filter({ hasText: "Request sent" })).toBeVisible();
  });

  test("the lender approves the request", async () => {
    await lender.goto("/incoming");
    const loan = lender.getByRole("listitem").filter({ hasText: toolName });
    await expect(loan.getByText("Pending")).toBeVisible();
    await loan.getByRole("button", { name: "Approve" }).click();
    // The confirmation dialog repeats the button's name, so scope to the dialog.
    await lender.getByRole("dialog").getByRole("button", { name: "Approve" }).click();
    await expect(loan.getByText("Approved")).toBeVisible();
  });

  test("the borrower sees the approval and the outbox row", async () => {
    await borrower.goto("/requests");
    const loan = borrower.getByRole("listitem").filter({ hasText: toolName });
    await expect(loan.getByText("Approved")).toBeVisible();

    // The vertical-slice page lists the outbox rows that the approval wrote.
    await borrower.goto("/slice");
    await expect(borrower.getByRole("list", { name: "Outbox rows" }).first()).toContainText("outbox:");
  });

  test("the lender closes the loan and archives the tool", async () => {
    await lender.goto("/incoming");
    const loan = lender.getByRole("listitem").filter({ hasText: toolName });
    await loan.getByRole("button", { name: "Mark returned" }).click();
    await lender.getByRole("dialog").getByRole("button", { name: "Confirm return" }).click();
    await expect(loan.getByText("Returned")).toBeVisible();

    await lender.goto("/listings");
    const listing = lender.getByRole("listitem").filter({ hasText: toolName });
    await listing.getByRole("button", { name: "Archive" }).click();
    await lender.getByRole("dialog").getByRole("button", { name: "Archive" }).click();
    await expect(listing.getByText("Archived")).toBeVisible();
  });
});

// "YYYY-MM-DD" in UTC, the clock that the app and Convex use for loan dates.
function isoDay(daysFromToday: number): string {
  return new Date(Date.now() + daysFromToday * 86_400_000).toISOString().slice(0, 10);
}
