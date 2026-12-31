"use client";

import { SignInButton } from "@clerk/nextjs";
import { Authenticated, AuthLoading, Unauthenticated, useQuery } from "convex/react";
import type { ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { LoadingMessage } from "@/components/ui/StateMessage";
import { api } from "@/convex/_generated/api";
import { buttonClass, cardClass } from "@/components/ui/styles";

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
        <div className={`${cardClass} flex max-w-xl flex-col items-start gap-4 p-6 sm:flex-row sm:items-center sm:p-8`}>
          <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-2xl bg-linear-to-br from-brand-50 to-brand-100 text-brand-700 ring-1 ring-inset ring-brand-200/60">
            <Icon name="key" className="size-6" />
          </span>
          <p className="flex-1 font-medium text-stone-800">Sign in to see this page.</p>
          <SignInButton mode="modal">
            <button type="button" className={buttonClass}>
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
