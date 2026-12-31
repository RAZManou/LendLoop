import { Icon } from "@/components/ui/Icon";
import { badgeClass } from "@/components/ui/styles";

type Status = "pending" | "approved" | "declined" | "returned";

// The status is told by an icon and a word, never by color alone.
const STYLES = {
  pending: { icon: "hourglass", label: "Pending", className: "bg-stone-100 text-stone-800 ring-stone-300" },
  approved: { icon: "check", label: "Approved", className: "bg-accent-50 text-accent-700 ring-accent-100" },
  declined: { icon: "x", label: "Declined", className: "bg-red-50 text-red-900 ring-red-200" },
  returned: { icon: "undo", label: "Returned", className: "bg-blue-50 text-blue-900 ring-blue-200" },
} as const;

export function LoanStatusBadge({ status, isOverdue }: { status: Status; isOverdue: boolean }) {
  const style = STYLES[status];
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <span className={`${badgeClass} ${style.className}`}>
        <Icon name={style.icon} className="size-3.5" />
        {style.label}
      </span>
      {isOverdue && (
        <span className={`${badgeClass} bg-red-50 text-red-900 ring-red-200`}>
          <Icon name="alert" className="size-3.5" />
          Overdue
        </span>
      )}
    </span>
  );
}
