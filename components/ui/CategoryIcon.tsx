import { Icon, type IconName } from "@/components/ui/Icon";
import type { ToolCategory } from "@/lib/categories";

const ICONS = {
  power_tools: "drill",
  hand_tools: "hammer",
  garden: "leaf",
  kitchen: "pot",
  camping: "tent",
  cleaning: "sparkles",
  other: "box",
} as const satisfies Record<ToolCategory, IconName>;

const SIZES = {
  sm: { box: "rounded-lg p-2", icon: "size-5" },
  lg: { box: "rounded-xl p-3.5", icon: "size-9" },
} as const;

// Stands in for a tool photo: photo upload is out of scope, so a tool shows
// the icon of its category. The category name is always written next to it.
export function CategoryIcon({ category, size = "sm" }: { category: ToolCategory; size?: keyof typeof SIZES }) {
  return (
    <span className={`inline-flex shrink-0 self-start bg-brand-50 text-brand-700 ${SIZES[size].box}`}>
      <Icon name={ICONS[category]} className={SIZES[size].icon} />
    </span>
  );
}
