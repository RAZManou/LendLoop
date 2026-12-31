import type { ComponentProps } from "react";
import { Icon } from "@/components/ui/Icon";
import { fieldClass } from "@/components/ui/styles";

// A native <select> (keyboard, screen readers and phone pickers for free)
// with the browser's arrow replaced by our chevron.
export function Select({ className = "", ...props }: ComponentProps<"select">) {
  return (
    <span className="relative flex">
      <select {...props} className={`${fieldClass} w-full cursor-pointer appearance-none pr-10 ${className}`} />
      <Icon name="chevronDown" className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-stone-500" />
    </span>
  );
}
