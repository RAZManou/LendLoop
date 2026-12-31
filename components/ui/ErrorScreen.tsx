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
      <div role="alert" className={`${cardClass} mx-auto flex max-w-lg flex-col items-center p-8 text-center sm:p-10`}>
        <span className="inline-flex size-14 items-center justify-center rounded-2xl bg-linear-to-br from-red-50 to-red-100 text-red-800 shadow-xs ring-1 ring-inset ring-red-200">
          <Icon name="alert" className="size-7" />
        </span>
        <h1 className="mt-5 text-2xl font-extrabold tracking-tight text-stone-900">This page could not load</h1>
        <p className="mt-2 text-stone-600">{errorMessage(error)}</p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-4">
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
