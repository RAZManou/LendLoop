"use client";

import { useQuery } from "convex/react";
import type { ReactNode } from "react";
import { ErrorMessage, LoadingMessage } from "@/components/ui/StateMessage";
import { api } from "@/convex/_generated/api";

// Shows the admin screens to admins only, so nobody else sees a wall of
// errors. This is UX: every `admin.*` function runs `requireAdmin` in Convex.
export function AdminGate({ children }: { children: ReactNode }) {
  const me = useQuery(api.users.current);
  if (me === undefined || me === null) {
    return <LoadingMessage />;
  }
  if (me.role !== "admin") {
    return <ErrorMessage>You are not allowed to see this page. It is for administrators.</ErrorMessage>;
  }
  return <>{children}</>;
}
