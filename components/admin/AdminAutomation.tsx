"use client";

import { useMutation, useQuery } from "convex/react";
import { EmptyMessage, LoadingMessage } from "@/components/ui/StateMessage";
import { secondaryButtonClass } from "@/components/ui/styles";
import { api } from "@/convex/_generated/api";
import { formatTimestamp } from "@/lib/loanForm";
import { useAction } from "@/lib/useAction";

const EVENT_LABELS = {
  "loan.requested": "Request sent",
  "loan.approved": "Request approved",
  "loan.declined": "Request declined",
  "loan.returned": "Tool returned",
} as const;

export function AdminAutomation() {
  const events = useQuery(api.admin.listFailedEvents, {});
  const failures = useQuery(api.admin.listWorkflowFailures, {});

  return (
    <section aria-labelledby="admin-automation">
      <h2 id="admin-automation" className="mb-3 text-xl font-semibold">
        Automation
      </h2>
      <p className="mb-4 max-w-prose text-sm text-stone-600">
        An event is listed here after five failed deliveries to n8n. Replaying it sends the same event again, so a
        notification is never created twice.
      </p>

      <h3 className="mb-2 font-medium">Failed events</h3>
      {events === undefined ? (
        <LoadingMessage>Loading failed events…</LoadingMessage>
      ) : events.length === 0 ? (
        <EmptyMessage>No failed events. Every notification was delivered.</EmptyMessage>
      ) : (
        <ul className="grid gap-3">
          {events.map((event) => (
            <FailedEventItem key={event.eventId} {...event} />
          ))}
        </ul>
      )}

      <h3 className="mt-8 mb-2 font-medium">n8n workflow failures</h3>
      {failures === undefined ? (
        <LoadingMessage>Loading workflow failures…</LoadingMessage>
      ) : failures.length === 0 ? (
        <EmptyMessage>No workflow failures reported.</EmptyMessage>
      ) : (
        <ul className="grid gap-3">
          {failures.map((failure) => (
            <li key={`${failure.workflowName}:${failure.executionId}:${failure.occurredAt}`} className="rounded-lg border border-stone-200 bg-white p-4">
              <p className="font-medium">{failure.workflowName}</p>
              <p className="mt-1 text-sm text-stone-600">
                Execution {failure.executionId}, node “{failure.lastNode}”, {formatTimestamp(failure.occurredAt)}
              </p>
              <p className="mt-2 text-sm">{failure.message}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function FailedEventItem({
  eventId,
  type,
  attempts,
  lastAttemptAt,
  lastError,
}: {
  eventId: string;
  type: keyof typeof EVENT_LABELS;
  attempts: number;
  lastAttemptAt?: number;
  lastError?: { code: string; message: string };
}) {
  const replayEvent = useMutation(api.admin.replayEvent);
  const { run, pending, error } = useAction();

  return (
    <li className="rounded-lg border border-stone-200 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h4 className="font-medium">{EVENT_LABELS[type]}</h4>
        <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-0.5 text-sm font-medium text-red-800 ring-1 ring-inset ring-red-200">
          <span aria-hidden="true">✕</span>
          Failed
        </span>
      </div>
      <p className="mt-1 text-sm text-stone-600">
        {attempts} {attempts === 1 ? "attempt" : "attempts"}
        {lastAttemptAt !== undefined && `, last on ${formatTimestamp(lastAttemptAt)}`}
      </p>
      {lastError && (
        <p className="mt-2 text-sm">
          {lastError.code}: {lastError.message}
        </p>
      )}
      <p className="mt-2 text-xs break-all text-stone-500">Event {eventId}</p>
      <div className="mt-3">
        <button
          type="button"
          disabled={pending}
          aria-label={`Replay ${EVENT_LABELS[type].toLowerCase()} event`}
          onClick={() => void run(() => replayEvent({ eventId }))}
          className={secondaryButtonClass}
        >
          {pending ? "Replaying…" : "Replay"}
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          ✕ {error}
        </p>
      )}
    </li>
  );
}
