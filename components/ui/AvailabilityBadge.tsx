import { formatDate } from "@/lib/loanForm";

type Availability = {
  state: "available" | "on_loan" | "overdue";
  until?: string;
  nextBookingStart?: string;
};

// The state is told by an icon and a word, never by color alone.
const STYLES = {
  available: { icon: "✓", label: "Available", className: "bg-green-50 text-green-900 ring-green-200" },
  on_loan: { icon: "⏱", label: "On loan", className: "bg-amber-50 text-amber-900 ring-amber-200" },
  overdue: { icon: "⚠", label: "Overdue", className: "bg-red-50 text-red-900 ring-red-200" },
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
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-sm font-medium ring-1 ring-inset ${style.className}`}>
      <span aria-hidden="true">{style.icon}</span>
      {style.label}
      {detail}
    </span>
  );
}
