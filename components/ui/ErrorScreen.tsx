"use client";

import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { buttonClass, cardClass, containerClass, linkClass } from "@/components/ui/styles";
import { errorMessage } from "@/lib/errorMessage";

// What an `error.tsx` shows: the sanitized message, a retry, and a way out.
export function ErrorScreen({
  error,
  reset,
  backHref,
  backLabel,
}: {
  error: Error;
  reset: () => void;
  backHref: string;
  backLabel: string;
}) {
  return (
    <main id="main" className={`${containerClass} py-10 sm:py-14`}>
      <div role="alert" className={`${cardClass} mx-auto flex max-w-lg flex-col items-center gap-3 p-8 text-center`}>
        <span className="rounded-full bg-red-50 p-3 text-red-800">
          <Icon name="alert" className="size-6" />
        </span>
        <h1 className="text-xl font-semibold text-stone-900">This page could not load</h1>
        <p className="text-stone-600">{errorMessage(error)}</p>
        <div className="mt-2 flex flex-wrap items-center justify-center gap-4">
          <button type="button" onClick={reset} className={buttonClass}>
            Try again
          </button>
          <Link href={backHref} className={linkClass}>
            {backLabel}
          </Link>
        </div>
      </div>
    </main>
  );
}
