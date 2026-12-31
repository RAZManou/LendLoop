import { clerkSetup } from "@clerk/testing/playwright";
import { expect, test } from "@playwright/test";
import { hasDemoUsers, hasLiveClerk, SKIP_REASON } from "./support/env";
import { signedInPage } from "./support/session";

// The admin link and screen are UX. These tests check what a person sees, and
// the Convex tests (`npm test`) check that `admin.*` rejects everyone else.
test.describe("admin screens", () => {
  test.skip(!hasLiveClerk || !hasDemoUsers, SKIP_REASON);

  test.beforeAll(async () => {
    await clerkSetup();
  });

  test("a regular user has no Admin link and is refused on /admin", async ({ browser }) => {
    const page = await signedInPage(browser, "borrower");
    await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Admin" })).toHaveCount(0);
    await page.goto("/admin");
    await expect(page.getByText("You are not allowed to see this page.")).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "All loans" })).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 2, name: "Automation" })).toHaveCount(0);
    await page.context().close();
  });

  test("an admin sees the Admin link and the admin screens", async ({ browser }) => {
    const page = await signedInPage(browser, "admin");
    await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Admin" })).toBeVisible();
    await page.goto("/admin");
    await expect(page.getByRole("heading", { level: 1, name: "Admin" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "All loans" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Automation" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 3, name: "Failed events" })).toBeVisible();
    await expect(page.getByText("You are not allowed to see this page.")).toHaveCount(0);
    await page.context().close();
  });
});
