import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";

// One fact on a card (who, when, why), led by a small icon.
export function Detail({ icon, children }: { icon: IconName; children: ReactNode }) {
  return (
    <p className="flex items-start gap-2">
      <Icon name={icon} className="mt-0.5 size-4 text-stone-500" />
      <span className="min-w-0">{children}</span>
    </p>
  );
}
