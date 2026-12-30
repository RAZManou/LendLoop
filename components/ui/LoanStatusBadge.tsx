type Status = "pending" | "approved" | "declined" | "returned";

// The status is told by an icon and a word, never by color alone.
const STYLES = {
  pending: { icon: "⏳", label: "Pending", className: "bg-stone-100 text-stone-800 ring-stone-300" },
  approved: { icon: "✓", label: "Approved", className: "bg-green-50 text-green-900 ring-green-200" },
  declined: { icon: "✕", label: "Declined", className: "bg-red-50 text-red-900 ring-red-200" },
  returned: { icon: "↩", label: "Returned", className: "bg-blue-50 text-blue-900 ring-blue-200" },
} as const;

const badge = "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-sm font-medium ring-1 ring-inset";

export function LoanStatusBadge({ status, isOverdue }: { status: Status; isOverdue: boolean }) {
  const style = STYLES[status];
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <span className={`${badge} ${style.className}`}>
        <span aria-hidden="true">{style.icon}</span>
        {style.label}
      </span>
      {isOverdue && (
        <span className={`${badge} bg-red-50 text-red-900 ring-red-200`}>
          <span aria-hidden="true">⚠</span>
          Overdue
        </span>
      )}
    </span>
  );
}
