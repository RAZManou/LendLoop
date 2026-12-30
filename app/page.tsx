"use client";

import { SignInButton, UserButton } from "@clerk/nextjs";
import { Authenticated, AuthLoading, Unauthenticated } from "convex/react";
import { CurrentUser } from "@/components/CurrentUser";
import { PublicToolList } from "@/components/PublicToolList";

export default function HomePage() {
  return (
    <>
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-4 py-3">
          <span className="text-lg font-semibold">LendLoop</span>
          {/* Convex's auth components wait until Convex has validated the token,
              not just until Clerk has a session. */}
          <AuthLoading>
            <span className="text-sm text-stone-500">Loading…</span>
          </AuthLoading>
          <Unauthenticated>
            <SignInButton mode="modal">
              <button
                type="button"
                className="rounded-md bg-stone-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-stone-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900"
              >
                Sign in
              </button>
            </SignInButton>
          </Unauthenticated>
          <Authenticated>
            <div className="flex items-center gap-3">
              <CurrentUser />
              <UserButton />
            </div>
          </Authenticated>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-10">
        <h1 className="text-3xl font-bold">Borrow tools from your neighbors</h1>
        <p className="mt-2 max-w-prose text-stone-600">
          LendLoop lets neighbors lend the tools they rarely use. Here is what is available right now.
        </p>
        <section aria-labelledby="available-tools" className="mt-8">
          <h2 id="available-tools" className="mb-4 text-xl font-semibold">
            Available tools
          </h2>
          <PublicToolList />
        </section>
      </main>
    </>
  );
}
