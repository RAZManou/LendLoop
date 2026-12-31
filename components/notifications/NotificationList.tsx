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
  request_event: { label: "Request update", icon: "bell", className: "bg-brand-50 text-brand-700 ring-brand-200/60" },
  overdue_reminder: { label: "Overdue reminder", icon: "alert", className: "bg-red-50 text-red-800 ring-red-200" },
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
    <ul className="grid max-w-3xl gap-3">
      {notifications.map((item) => {
        const kind = KINDS[item.kind];
        return (
          <li key={item._id} className={`${cardClass} flex gap-4 p-5`}>
            <span className={`inline-flex size-11 shrink-0 items-center justify-center self-start rounded-xl ring-1 ring-inset ${kind.className}`}>
              <Icon name={kind.icon} className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
                <p className="text-sm font-semibold text-stone-900">{kind.label}</p>
                <p className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-500">
                  <Icon name="clock" className="size-3.5" />
                  <time dateTime={new Date(item.occurredAt).toISOString()}>{formatTimestamp(item.occurredAt)}</time>
                </p>
              </div>
              {/* Plain text: React escapes it. */}
              <p className="mt-1 text-stone-700">{item.message}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
