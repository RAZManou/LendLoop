"use client";

import { useQuery } from "convex/react";
import { EmptyMessage, LoadingMessage } from "@/components/ui/StateMessage";
import { api } from "@/convex/_generated/api";
import { formatTimestamp } from "@/lib/loanForm";

const KIND_LABELS = {
  request_event: "Request update",
  overdue_reminder: "Overdue reminder",
} as const;

export function NotificationList() {
  const notifications = useQuery(api.notifications.listMine, {});

  if (notifications === undefined) {
    return <LoadingMessage>Loading notifications…</LoadingMessage>;
  }
  if (notifications.length === 0) {
    return (
      <EmptyMessage>
        No notifications yet. They appear here when a request is made, answered or returned, and when a loan is overdue.
      </EmptyMessage>
    );
  }
  return (
    <ul className="grid gap-3">
      {notifications.map((item) => (
        <li key={item._id} className="rounded-lg border border-stone-200 bg-white p-4">
          <p className="text-sm font-medium text-stone-600">
            <span aria-hidden="true">🔔 </span>
            {KIND_LABELS[item.kind]} · <time dateTime={new Date(item.occurredAt).toISOString()}>{formatTimestamp(item.occurredAt)}</time>
          </p>
          {/* Plain text: React escapes it. */}
          <p className="mt-1 text-stone-900">{item.message}</p>
        </li>
      ))}
    </ul>
  );
}
