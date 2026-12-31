import { expect, test } from "@playwright/test";
import { hasLiveClerk } from "./support/env";

// Needs Clerk to load, to know that nobody is signed in. With the placeholder
// keys of CI it never does, so this file only runs with the real dev keys.
test.describe("signed-out visitor", () => {
  test.skip(!hasLiveClerk, "needs real Clerk keys in .env.local, with `npm run dev` running");

  test("sees a sign-in button on the landing page", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("button", { name: "Sign in to borrow or lend" })).toBeVisible();
  });

  for (const path of ["/tools", "/listings", "/requests", "/incoming", "/notifications", "/admin"]) {
    test(`${path} asks to sign in and shows no private data`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByText("Sign in to see this page.")).toBeVisible();
      await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(0);
    });
  }
});
