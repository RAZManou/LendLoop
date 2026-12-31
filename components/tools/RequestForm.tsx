"use client";

import { useMutation } from "convex/react";
import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { Icon } from "@/components/ui/Icon";
import { ResultMessage } from "@/components/ui/StateMessage";
import { buttonClass, fieldClass, hintClass, labelClass, linkClass } from "@/components/ui/styles";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { LOAN_MAX_ADVANCE_DAYS, LOAN_MAX_DAYS, overlaps } from "@/convex/lib/loanRules";
import { errorCode, errorMessage } from "@/lib/errorMessage";
import { browserToday, describeDateProblem, formatDate } from "@/lib/loanForm";

// A request that fails on a rule gets a sentence that says what to change.
function requestErrorMessage(error: unknown): string {
  if (errorCode(error) === "CONFLICT") {
    return "Those dates are no longer free, or you already have a pending request for this tool.";
  }
  return errorMessage(error);
}

export function RequestForm({
  toolId,
  blockedRanges,
}: {
  toolId: Id<"tools">;
  blockedRanges: { startDate: string; endDate: string }[];
}) {
  const request = useMutation(api.loans.request);
  const [today] = useState(browserToday);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  // State updates are asynchronous, so two quick clicks could both pass a
  // `submitting` check. The ref flips at once and closes that gap.
  const inFlight = useRef(false);

  const dateProblem = describeDateProblem(startDate, endDate, today);
  const clash =
    dateProblem === null && blockedRanges.some((range) => overlaps(range, { startDate, endDate }))
      ? "Those dates overlap a booking that is already approved."
      : null;
  const problem = dateProblem ?? clash;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (inFlight.current || problem !== null) {
      return;
    }
    inFlight.current = true;
    setSubmitting(true);
    setResult(null);
    try {
      // The borrower is the caller and "today" is the server's: neither is sent.
      await request({ toolId, startDate, endDate });
      setResult({ ok: true, text: "Request sent. The lender will answer it soon." });
      setStartDate("");
      setEndDate("");
    } catch (error) {
      setResult({ ok: false, text: requestErrorMessage(error) });
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  const touched = startDate !== "" || endDate !== "";
  const showProblem = touched && problem !== null;
  const describedBy = showProblem ? "request-hint request-problem" : "request-hint";

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <p id="request-hint" className={hintClass}>
        Pick the first and the last day you need it. A loan lasts up to {LOAN_MAX_DAYS} days and starts within{" "}
        {LOAN_MAX_ADVANCE_DAYS} days. The lender approves or declines, and you get a notification either way.
      </p>
      <div className="flex flex-wrap gap-4">
        <label className={labelClass}>
          From
          <input type="date" required min={today} value={startDate} onChange={(e) => setStartDate(e.target.value)} aria-invalid={showProblem} aria-describedby={describedBy} className={fieldClass} />
        </label>
        <label className={labelClass}>
          To (included)
          <input type="date" required min={startDate || today} value={endDate} onChange={(e) => setEndDate(e.target.value)} aria-invalid={showProblem} aria-describedby={describedBy} className={fieldClass} />
        </label>
      </div>
      {/* Always mounted, so screen readers announce the text when it changes. */}
      <div aria-live="polite" className="min-h-5 text-sm text-red-700">
        {showProblem && <p id="request-problem">{problem}</p>}
      </div>
      <div>
        <button type="submit" disabled={submitting || problem !== null} className={buttonClass}>
          {submitting ? "Sending…" : "Send request"}
        </button>
      </div>
      {result && (
        <ResultMessage ok={result.ok}>
          {result.text}
          {result.ok && (
            <>
              {" "}
              <Link href="/requests" className={linkClass}>
                See it in My requests
              </Link>
            </>
          )}
        </ResultMessage>
      )}
    </form>
  );
}

export function BookedRanges({ ranges }: { ranges: { startDate: string; endDate: string }[] }) {
  if (ranges.length === 0) {
    return (
      <p className="text-sm text-stone-600">No approved bookings yet. Any dates in the next {LOAN_MAX_ADVANCE_DAYS} days are free.</p>
    );
  }
  return (
    <ul className="flex flex-wrap gap-2">
      {ranges.map((range) => (
        <li
          key={`${range.startDate}-${range.endDate}`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-sm text-stone-700"
        >
          <Icon name="calendar" className="size-4 text-stone-500" />
          {formatDate(range.startDate)} to {formatDate(range.endDate)}
        </li>
      ))}
    </ul>
  );
}
