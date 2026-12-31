import { Icon } from "@/components/ui/Icon";

// The round arrow in the corner of a clickable card. It fills with terracotta
// when the card (a `group`) is hovered. Decoration: the title link names the target.
export function CardArrow({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-stone-100 text-stone-500 transition duration-200 ease-soft group-hover:bg-brand-600 group-hover:text-white ${className}`}
    >
      <Icon name="arrowRight" className="size-4 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5" />
    </span>
  );
}
