"use client";

import { SignInButton } from "@clerk/nextjs";
import { Authenticated, Unauthenticated } from "convex/react";
import Link from "next/link";
import { PublicToolList } from "@/components/PublicToolList";
import { buttonClass } from "@/components/ui/styles";

export default function HomePage() {
  return (
    <main id="main" className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="text-3xl font-bold">Borrow tools from your neighbors</h1>
      <p className="mt-2 max-w-prose text-stone-600">
        LendLoop lets neighbors lend the tools they rarely use. Here is what is available right now.
      </p>
      <div className="mt-5">
        <Unauthenticated>
          <SignInButton mode="modal">
            <button type="button" className={buttonClass}>
              Sign in to borrow or lend
            </button>
          </SignInButton>
        </Unauthenticated>
        <Authenticated>
          <Link href="/tools" className={`inline-block ${buttonClass}`}>
            Browse all tools
          </Link>
        </Authenticated>
      </div>
      <section aria-labelledby="available-tools" className="mt-8">
        <h2 id="available-tools" className="mb-4 text-xl font-semibold">
          Available tools
        </h2>
        <PublicToolList />
      </section>
    </main>
  );
}
