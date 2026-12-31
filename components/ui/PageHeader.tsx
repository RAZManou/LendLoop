import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";

// The title of a screen and one line on what it is for, so a first-time
// visitor knows where they are.
export function PageHeader({ icon, title, children }: { icon: IconName; title: string; children: ReactNode }) {
  return (
    <div className="mb-10 flex items-start gap-5">
      <span className="hidden size-14 shrink-0 items-center justify-center rounded-2xl bg-linear-to-br from-brand-50 to-brand-100 text-brand-700 shadow-xs ring-1 ring-inset ring-brand-200/60 sm:inline-flex">
        <Icon name={icon} className="size-7" />
      </span>
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight text-stone-900 sm:text-4xl">{title}</h1>
        <p className="mt-2 max-w-2xl text-base text-stone-600 sm:text-lg">{children}</p>
      </div>
    </div>
  );
}
