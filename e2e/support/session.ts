import type { Browser, Page } from "@playwright/test";
import { clerk } from "@clerk/testing/playwright";
import { demoEmails } from "./env";

type Role = keyof typeof demoEmails;

// One browser context per role, so the lender and the borrower have separate
// cookies. The sign-in uses a one-time ticket that Clerk's backend issues for
// the email, so no password is stored in the test setup.
export async function signedInPage(browser: Browser, role: Role): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  // Clerk must be loaded on an unprotected page before the helper can sign in.
  await page.goto("/");
  await clerk.signIn({ page, emailAddress: demoEmails[role] });
  // Convex validates the token a moment later. The navigation only shows once it has.
  await page.goto("/tools");
  await page.getByRole("navigation", { name: "Main" }).waitFor();
  return page;
}
