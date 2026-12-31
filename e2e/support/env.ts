// What the environment can offer decides which tests run, so a test never
// fails for a missing key. Each skip prints its reason.

function isReal(value: string | undefined): value is string {
  return value !== undefined && value !== "" && !value.includes("replace_me");
}

export const hasLiveClerk = isReal(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) && isReal(process.env.CLERK_SECRET_KEY);

export const demoEmails = {
  lender: process.env.E2E_LENDER_EMAIL ?? "",
  borrower: process.env.E2E_BORROWER_EMAIL ?? "",
  admin: process.env.E2E_ADMIN_EMAIL ?? "",
};

export const hasDemoUsers = Object.values(demoEmails).every((email) => email !== "");

export const SKIP_REASON =
  "needs real Clerk keys and E2E_LENDER_EMAIL, E2E_BORROWER_EMAIL, E2E_ADMIN_EMAIL in .env.local, with `npm run dev` running (see README, End-to-end tests)";
