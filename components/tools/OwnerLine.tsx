import { Icon } from "@/components/ui/Icon";
import { TrustedBadge } from "@/components/ui/TrustedBadge";

// Who lends a tool, on the card and on the tool page.
export function OwnerLine({
  ownerName,
  isOwner,
  ownerIsTrustedLender,
}: {
  ownerName: string;
  isOwner: boolean;
  ownerIsTrustedLender: boolean;
}) {
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-stone-600">
      <span className="inline-flex items-center gap-1.5">
        <Icon name="user" className="size-4 text-stone-500" />
        {isOwner ? "Your tool" : `Lent by ${ownerName}`}
      </span>
      {ownerIsTrustedLender && <TrustedBadge />}
    </p>
  );
}
