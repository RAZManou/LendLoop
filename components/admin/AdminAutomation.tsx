"use client";

import { useMutation, useQuery } from "convex/react";
import type { ReactNode } from "react";
import { Detail } from "@/components/ui/Detail";
import { Icon, type IconName } from "@/components/ui/Icon";
import { EmptyMessage, LoadingMessage, ResultMessage } from "@/components/ui/StateMessage";
import { badgeClass, cardClass, secondaryButtonClass, sectionHelpClass, sectionTitleClass } from "@/components/ui/styles";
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
      <h2 id="admin-automation" className={sectionTitleClass}>
        Automation
      </h2>
      <p className={sectionHelpClass}>
        n8n turns loan events into notifications and sends the daily overdue reminders. When that fails, it shows up here.
      </p>

      <SubHeading icon="loop" title="Failed events">
        An event is listed here after five failed deliveries to n8n. Replaying it sends the same event again, so a
        notification is never created twice.
      </SubHeading>
      {events === undefined ? (
        <LoadingMessage>Loading failed events…</LoadingMessage>
      ) : events.length === 0 ? (
        <EmptyMessage>No failed events. Every notification was delivered, so there is nothing to replay.</EmptyMessage>
      ) : (
        <ul className="grid gap-5 lg:grid-cols-2">
          {events.map((event) => (
            <FailedEventItem key={event.eventId} {...event} />
          ))}
        </ul>
      )}

      <div className="mt-10">
        <SubHeading icon="alert" title="n8n workflow failures">
          Reported by n8n&apos;s error workflow when a run fails. Read-only: look the execution up in n8n to see what went
          wrong. A request notification that keeps failing also lands in Failed events above, ready to replay.
        </SubHeading>
      </div>
      {failures === undefined ? (
        <LoadingMessage>Loading workflow failures…</LoadingMessage>
      ) : failures.length === 0 ? (
        <EmptyMessage>No workflow failures reported. If an n8n run fails, its error shows up here.</EmptyMessage>
      ) : (
        <ul className="grid gap-5 lg:grid-cols-2">
          {failures.map((failure) => (
            <li key={`${failure.workflowName}:${failure.executionId}:${failure.occurredAt}`} className={`${cardClass} p-5`}>
              <p className="text-lg font-bold tracking-tight text-stone-900">{failure.workflowName}</p>
              <div className="mt-2 grid gap-1.5 text-sm text-stone-600">
                <Detail icon="clock">
                  Execution {failure.executionId}, node “{failure.lastNode}”, {formatTimestamp(failure.occurredAt)}
                </Detail>
                <Detail icon="alert">
                  <span className="text-stone-900">{failure.message}</span>
                </Detail>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// A heading inside the Automation block, led by an icon chip.
function SubHeading({ icon, title, children }: { icon: IconName; title: string; children: ReactNode }) {
  return (
    <div className="mb-5 flex items-start gap-3">
      <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-stone-900/5 text-stone-700">
        <Icon name={icon} className="size-4.5" />
      </span>
      <div>
        <h3 className="text-lg font-bold tracking-tight text-stone-900">{title}</h3>
        <p className="mt-0.5 max-w-prose text-sm text-stone-600">{children}</p>
      </div>
    </div>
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
    <li className={`${cardClass} flex flex-col p-5`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h4 className="text-lg font-bold tracking-tight text-stone-900">{EVENT_LABELS[type]}</h4>
        <span className={`${badgeClass} bg-red-50 text-red-900 ring-red-200`}>
          <Icon name="x" className="size-3.5" />
          Failed
        </span>
      </div>
      <div className="mt-2 grid gap-1.5 text-sm text-stone-600">
        <Detail icon="clock">
          {attempts} {attempts === 1 ? "attempt" : "attempts"}
          {lastAttemptAt !== undefined && `, last on ${formatTimestamp(lastAttemptAt)}`}
        </Detail>
        {lastError && (
          <Detail icon="alert">
            <span className="text-stone-900">
              {lastError.code}: {lastError.message}
            </span>
          </Detail>
        )}
      </div>
      <p className="mt-2 font-mono text-xs break-all text-stone-500">Event {eventId}</p>
      <div className="mt-auto pt-5">
        <button
          type="button"
          disabled={pending}
          aria-label={`Replay ${EVENT_LABELS[type].toLowerCase()} event`}
          onClick={() => void run(() => replayEvent({ eventId }))}
          className={secondaryButtonClass}
        >
          <Icon name="loop" className="size-4" />
          {pending ? "Replaying…" : "Replay"}
        </button>
      </div>
      {error && (
        <div className="mt-2">
          <ResultMessage ok={false}>{error}</ResultMessage>
        </div>
      )}
    </li>
  );
}
