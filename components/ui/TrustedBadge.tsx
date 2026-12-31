import { Icon } from "@/components/ui/Icon";
import { badgeClass } from "@/components/ui/styles";

// An admin marks a lender as trusted (R6). The All tools help text says what
// it means, rather than a tooltip that touch screens never show.
export function TrustedBadge() {
  return (
    <span className={`${badgeClass} bg-accent-50 text-accent-700 ring-accent-100`}>
      <Icon name="shield" className="size-3.5" />
      Trusted lender
    </span>
  );
}
