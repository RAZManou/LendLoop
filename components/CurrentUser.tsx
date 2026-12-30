"use client";

import { useMutation, useQuery } from "convex/react";
import { useEffect } from "react";
import { api } from "@/convex/_generated/api";

// Rendered only inside <Authenticated>, so Convex has already verified the
// Clerk token when the mutation runs.
export function CurrentUser() {
  const ensureCurrentUser = useMutation(api.users.ensureCurrentUser);
  const me = useQuery(api.users.current);

  useEffect(() => {
    ensureCurrentUser().catch(() => {
      // The query below stays null and the UI shows the generic state.
    });
  }, [ensureCurrentUser]);

  if (!me) {
    return <span className="text-sm text-stone-500">Setting up your account…</span>;
  }
  return <span className="text-sm text-stone-700">Hi, {me.displayName}</span>;
}
