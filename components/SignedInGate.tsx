"use client";

import { SignInButton } from "@clerk/nextjs";
import { Authenticated, AuthLoading, Unauthenticated, useQuery } from "convex/react";
import type { ReactNode } from "react";
import { LoadingMessage } from "@/components/ui/StateMessage";
import { api } from "@/convex/_generated/api";
import { buttonClass } from "@/components/ui/styles";

// Private screens render their content only for a signed-in user whose
// `users` row exists. The header's `CurrentUser` creates that row right after
// sign-in, and a private query run before then would throw.
// This is UX: Convex enforces who may read what.
export function SignedInGate({ children }: { children: ReactNode }) {
  return (
    <>
      <AuthLoading>
        <LoadingMessage />
      </AuthLoading>
      <Unauthenticated>
        <div className="rounded-lg border border-stone-200 bg-white p-6">
          <p className="text-stone-700">Sign in to see this page.</p>
          <SignInButton mode="modal">
            <button type="button" className={`mt-4 ${buttonClass}`}>
              Sign in
            </button>
          </SignInButton>
        </div>
      </Unauthenticated>
      <Authenticated>
        <WhenAccountReady>{children}</WhenAccountReady>
      </Authenticated>
    </>
  );
}

function WhenAccountReady({ children }: { children: ReactNode }) {
  const me = useQuery(api.users.current);
  if (!me) {
    return <LoadingMessage>Setting up your account…</LoadingMessage>;
  }
  return <>{children}</>;
}
