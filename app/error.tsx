"use client";

import { ErrorScreen } from "@/components/ui/ErrorScreen";

// The safety net for any screen without its own `error.tsx`.
export default function AppError({ error, reset }: { error: Error; reset: () => void }) {
  return <ErrorScreen error={error} reset={reset} backHref="/" backLabel="Back to the home page" />;
}
