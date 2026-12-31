"use client";

import { ErrorScreen } from "@/components/ui/ErrorScreen";

export default function ToolError({ error, reset }: { error: Error; reset: () => void }) {
  return <ErrorScreen error={error} reset={reset} backHref="/tools" backLabel="Back to all tools" />;
}
