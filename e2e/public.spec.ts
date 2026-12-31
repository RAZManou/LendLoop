import { expect, test } from "@playwright/test";

// These tests need no account and no live service, so CI runs them with
// placeholder keys: only what the page renders by itself is checked here.
test.describe("public page", () => {
  test("renders the landing page for an anonymous visitor", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/LendLoop/);
    await expect(page.getByRole("heading", { level: 1, name: "Borrow tools from your neighbors" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Available tools" })).toBeVisible();
  });

  test("offers a skip link as the first tab stop", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Skip to main content" });
    await expect(skip).toBeFocused();
    await expect(skip).toBeVisible();
  });

  test("does not show private navigation to an anonymous visitor", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(0);
  });

  test("sends the security headers and hides the framework", async ({ request }) => {
    const response = await request.get("/");
    const headers = response.headers();
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-powered-by"]).toBeUndefined();
  });
});
