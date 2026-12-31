import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";

// The title of a screen and one line on what it is for, so a first-time
// visitor knows where they are.
export function PageHeader({ icon, title, children }: { icon: IconName; title: string; children: ReactNode }) {
  return (
    <div className="mb-8 flex items-start gap-4">
      <span className="hidden rounded-xl bg-brand-50 p-3 text-brand-700 sm:inline-flex">
        <Icon name={icon} className="size-6" />
      </span>
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-stone-900">{title}</h1>
        <p className="mt-1 max-w-prose text-stone-600">{children}</p>
      </div>
    </div>
  );
}
