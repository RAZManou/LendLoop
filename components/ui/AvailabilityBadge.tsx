import { Icon } from "@/components/ui/Icon";
import { badgeClass } from "@/components/ui/styles";
import { formatDate } from "@/lib/loanForm";

type Availability = {
  state: "available" | "on_loan" | "overdue";
  until?: string;
  nextBookingStart?: string;
};

// The state is told by an icon and a word, never by color alone.
const STYLES = {
  available: { icon: "check", label: "Available", className: "bg-accent-50 text-accent-700 ring-accent-100" },
  on_loan: { icon: "clock", label: "On loan", className: "bg-amber-50 text-amber-900 ring-amber-200" },
  overdue: { icon: "alert", label: "Overdue", className: "bg-red-50 text-red-900 ring-red-200" },
} as const;

export function AvailabilityBadge({ availability }: { availability: Availability }) {
  const style = STYLES[availability.state];
  const detail =
    availability.state === "on_loan" && availability.until
      ? ` until ${formatDate(availability.until)}`
      : availability.state === "overdue" && availability.until
        ? ` since ${formatDate(availability.until)}`
        : "";
  return (
    <span className={`${badgeClass} ${style.className}`}>
      <Icon name={style.icon} className="size-3.5" />
      {style.label}
      {detail}
    </span>
  );
}
