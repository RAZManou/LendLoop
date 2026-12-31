import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";
import type { ToolCategory } from "@/lib/categories";

export const CATEGORY_ICONS = {
  power_tools: "drill",
  hand_tools: "hammer",
  garden: "leaf",
  kitchen: "pot",
  camping: "tent",
  cleaning: "sparkles",
  other: "box",
} as const satisfies Record<ToolCategory, IconName>;

// One soft tint per category, so a grid of tools is easy to scan. The tints
// only color decoration: the category name is always written as text.
const TINTS = {
  power_tools: { cover: "from-amber-100 via-orange-50 to-amber-50", icon: "text-amber-700", tile: "bg-amber-50" },
  hand_tools: { cover: "from-stone-200 via-stone-100 to-stone-50", icon: "text-stone-700", tile: "bg-stone-100" },
  garden: { cover: "from-accent-100 via-accent-50 to-lime-50", icon: "text-accent-700", tile: "bg-accent-50" },
  kitchen: { cover: "from-rose-100 via-rose-50 to-orange-50", icon: "text-rose-700", tile: "bg-rose-50" },
  camping: { cover: "from-sky-100 via-sky-50 to-cyan-50", icon: "text-sky-700", tile: "bg-sky-50" },
  cleaning: { cover: "from-teal-100 via-cyan-50 to-teal-50", icon: "text-teal-700", tile: "bg-teal-50" },
  other: { cover: "from-brand-100 via-brand-50 to-orange-50", icon: "text-brand-700", tile: "bg-brand-50" },
} as const satisfies Record<ToolCategory, { cover: string; icon: string; tile: string }>;

const SIZES = {
  sm: { box: "rounded-xl p-2", icon: "size-5" },
  lg: { box: "rounded-2xl p-3.5", icon: "size-9" },
} as const;

// Stands in for a tool photo: photo upload is out of scope, so a tool shows
// the icon of its category. The category name is always written next to it.
export function CategoryIcon({ category, size = "sm" }: { category: ToolCategory; size?: keyof typeof SIZES }) {
  const tint = TINTS[category];
  return (
    <span className={`inline-flex shrink-0 self-start ring-1 ring-inset ring-stone-900/5 ${tint.tile} ${tint.icon} ${SIZES[size].box}`}>
      <Icon name={CATEGORY_ICONS[category]} className={SIZES[size].icon} />
    </span>
  );
}

// The top of a tool card: a tinted, dotted panel with the category icon on a
// frosted tile, like a product photo. Inside a `group` card the tile tilts on
// hover. `children` sit in its top-right corner (the availability badge).
export function CategoryCover({ category, children }: { category: ToolCategory; children?: ReactNode }) {
  const tint = TINTS[category];
  return (
    <div className={`relative flex h-36 items-center justify-center overflow-hidden bg-linear-to-br pt-7 ${tint.cover}`}>
      <span
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(circle_at_1px_1px,rgb(41_37_36/0.08)_1px,transparent_0)] bg-size-[14px_14px]"
      />
      <span
        className={`relative inline-flex size-16 items-center justify-center rounded-2xl bg-white/80 shadow-sm ring-1 ring-white transition-transform duration-300 ease-soft motion-safe:group-hover:-rotate-6 motion-safe:group-hover:scale-110 ${tint.icon}`}
      >
        <Icon name={CATEGORY_ICONS[category]} className="size-8" />
      </span>
      {children && <div className="absolute right-3 top-3">{children}</div>}
    </div>
  );
}
