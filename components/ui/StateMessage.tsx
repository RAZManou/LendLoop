import type { ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";

// One look for the loading, empty and error states of every screen.
export function LoadingMessage({ children = "Loading…" }: { children?: ReactNode }) {
  return (
    <p role="status" className="flex items-center gap-2.5 text-sm font-medium text-stone-600">
      {/* A spinning ring. Under reduced motion it stays still, and the text still says what is happening. */}
      <span className="size-4 rounded-full border-2 border-brand-200 border-t-brand-600 motion-safe:animate-spin" aria-hidden="true" />
      {children}
    </p>
  );
}

// `action` is the next step (usually a link or a button), shown under the text.
export function EmptyMessage({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-card border-2 border-dashed border-stone-200 bg-white/70 px-6 py-10 text-center text-stone-600">
      <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-linear-to-br from-brand-50 to-brand-100 text-brand-700 ring-1 ring-inset ring-brand-200/60">
        <Icon name="inbox" className="size-6" />
      </span>
      <p className="max-w-prose">{children}</p>
      {action}
    </div>
  );
}

// The outcome of a form or a button, under it. A success is a `status` and a
// failure an `alert`, so screen readers announce both.
export function ResultMessage({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <p role={ok ? "status" : "alert"} className={`flex items-start gap-1.5 text-sm ${ok ? "text-accent-700" : "text-red-700"}`}>
      <Icon name={ok ? "check" : "x"} className="mt-0.5 size-4" />
      <span>{children}</span>
    </p>
  );
}

export function ErrorMessage({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="flex items-start gap-2.5 rounded-2xl bg-red-50 p-4 text-sm font-medium text-red-800 ring-1 ring-inset ring-red-200">
      <Icon name="alert" className="mt-0.5 size-4" />
      <span>{children}</span>
    </p>
  );
}
