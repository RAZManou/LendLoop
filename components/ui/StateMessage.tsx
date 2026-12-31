import type { ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";

// One look for the loading, empty and error states of every screen.
export function LoadingMessage({ children = "Loading…" }: { children?: ReactNode }) {
  return (
    <p role="status" className="flex items-center gap-2 text-stone-500">
      <span className="size-2 rounded-full bg-brand-400 motion-safe:animate-pulse" aria-hidden="true" />
      {children}
    </p>
  );
}

// `action` is the next step (usually a link or a button), shown under the text.
export function EmptyMessage({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-card border border-dashed border-stone-300 bg-white/60 p-8 text-center text-stone-600">
      <span className="rounded-full bg-brand-50 p-2.5 text-brand-700">
        <Icon name="inbox" className="size-5" />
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
    <p role="alert" className="flex items-start gap-2 rounded-card border border-red-200 bg-red-50 p-4 text-red-800">
      <Icon name="alert" className="mt-0.5 size-4" />
      <span>{children}</span>
    </p>
  );
}
