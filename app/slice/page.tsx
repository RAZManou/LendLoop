"use client";

import { SignInButton, UserButton } from "@clerk/nextjs";
import { Authenticated, AuthLoading, Unauthenticated, useQuery } from "convex/react";
import Link from "next/link";
import type { ReactNode } from "react";
import { CurrentUser } from "@/components/CurrentUser";
import { CreateToolForm } from "@/components/slice/CreateToolForm";
import { IncomingRequests, MyRequests } from "@/components/slice/LoanList";
import { ToolsToBorrow } from "@/components/slice/ToolsToBorrow";
import { api } from "@/convex/_generated/api";

// A deliberately plain page that exercises the whole backend chain once:
// Clerk sign-in, Convex functions, the loan state machine and the outbox.
// The real screens replace it in M3.
export default function SlicePage() {
  return (
    <>
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-4 py-3">
          <Link href="/" className="text-lg font-semibold">
            LendLoop
          </Link>
          <AuthLoading>
            <span className="text-sm text-stone-500">Loading…</span>
          </AuthLoading>
          <Unauthenticated>
            <SignInButton mode="modal">
              <button type="button" className="rounded-md bg-stone-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-stone-700">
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
        <h1 className="text-3xl font-bold">Vertical slice</h1>
        <p className="mt-2 max-w-prose text-stone-600">
          List a tool, request one from another account, approve it, and watch the outbox rows appear.
        </p>
        <Unauthenticated>
          <p className="mt-6 text-stone-600">Sign in to try it.</p>
        </Unauthenticated>
        <Authenticated>
          <WhenAccountReady>
            <Section title="List a tool">
              <CreateToolForm />
            </Section>
            <Section title="Borrow a tool">
              <ToolsToBorrow />
            </Section>
            <Section title="My requests">
              <MyRequests />
            </Section>
            <Section title="Incoming requests">
              <IncomingRequests />
            </Section>
          </WhenAccountReady>
        </Authenticated>
      </main>
    </>
  );
}

// Every private query needs the `users` row, which `CurrentUser` creates right
// after sign-in. Rendering the sections before that would make them throw.
function WhenAccountReady({ children }: { children: ReactNode }) {
  const me = useQuery(api.users.current);
  if (!me) {
    return <p className="mt-6 text-stone-500">Setting up your account…</p>;
  }
  return <>{children}</>;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="mb-3 text-xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}
