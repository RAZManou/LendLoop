"use client";

import { useQuery } from "convex/react";
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { EmptyMessage, LoadingMessage } from "@/components/ui/StateMessage";
import { cardClass, linkClass } from "@/components/ui/styles";
import { api } from "@/convex/_generated/api";
import { formatTimestamp } from "@/lib/loanForm";

// The kind is told by its label as well as by its icon and color.
const KINDS = {
  request_event: { label: "Request update", icon: "bell", className: "bg-brand-50 text-brand-700" },
  overdue_reminder: { label: "Overdue reminder", icon: "alert", className: "bg-red-50 text-red-800" },
} as const;

export function NotificationList() {
  const notifications = useQuery(api.notifications.listMine, {});

  if (notifications === undefined) {
    return <LoadingMessage>Loading notifications…</LoadingMessage>;
  }
  if (notifications.length === 0) {
    return (
      <EmptyMessage
        action={
          <Link href="/tools" className={linkClass}>
            Browse all tools
          </Link>
        }
      >
        No notifications yet. They appear here when a request is made, answered or returned, and when a loan is overdue.
        Request a tool to get your first one.
      </EmptyMessage>
    );
  }
  return (
    <ul className="grid gap-3">
      {notifications.map((item) => {
        const kind = KINDS[item.kind];
        return (
          <li key={item._id} className={`${cardClass} flex gap-4 p-4`}>
            <span className={`self-start rounded-lg p-2 ${kind.className}`}>
              <Icon name={kind.icon} className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-medium text-stone-600">
                {kind.label} · <time dateTime={new Date(item.occurredAt).toISOString()}>{formatTimestamp(item.occurredAt)}</time>
              </p>
              {/* Plain text: React escapes it. */}
              <p className="mt-1 text-stone-900">{item.message}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
