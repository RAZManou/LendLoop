import { badgeClass } from "@/components/ui/styles";
import { formatDate } from "@/lib/loanForm";

type Availability = {
  state: "available" | "on_loan" | "overdue";
  until?: string;
  nextBookingStart?: string;
};

// The state is told by a word, never by color alone. A colored dot leads it,
// and "Available" pulses softly (motion-safe only).
const STYLES = {
  available: { label: "Available", className: "bg-accent-50 text-accent-700 ring-accent-100", dot: "bg-accent-600 motion-safe:animate-pulse" },
  on_loan: { label: "On loan", className: "bg-amber-50 text-amber-900 ring-amber-200", dot: "bg-amber-500" },
  overdue: { label: "Overdue", className: "bg-red-50 text-red-900 ring-red-200", dot: "bg-red-600" },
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
      <span className={`size-1.5 rounded-full ${style.dot}`} aria-hidden="true" />
      {style.label}
      {detail}
    </span>
  );
}
