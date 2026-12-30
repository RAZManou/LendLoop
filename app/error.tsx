"use client";

import Link from "next/link";
import { ErrorMessage } from "@/components/ui/StateMessage";
import { errorMessage } from "@/lib/errorMessage";

// The safety net for any screen without its own `error.tsx`.
export default function AppError({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <main id="main" className="mx-auto max-w-4xl px-4 py-10">
      <ErrorMessage>{errorMessage(error)}</ErrorMessage>
      <div className="mt-4 flex gap-4 text-sm">
        <button type="button" onClick={reset} className="underline">
          Try again
        </button>
        <Link href="/" className="underline">
          Back to the home page
        </Link>
      </div>
    </main>
  );
}
