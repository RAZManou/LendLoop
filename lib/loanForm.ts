import {
  addDays,
  areLoanDatesValid,
  isValidDate,
  LOAN_MAX_ADVANCE_DAYS,
  LOAN_MAX_DAYS,
  todayUtc,
} from "../convex/lib/loanRules";

// Friendly wording for the request form. This is UX only: `loans.request`
// re-checks every rule on the server, with its own clock, so a user who edits
// the page still cannot book anything the rules forbid.
export function describeDateProblem(startDate: string, endDate: string, today: string): string | null {
  if (!isValidDate(startDate) || !isValidDate(endDate)) {
    return "Pick a start and an end date.";
  }
  if (startDate < today) {
    return "The start date cannot be in the past.";
  }
  if (endDate < startDate) {
    return "The end date must be on or after the start date.";
  }
  if (!areLoanDatesValid({ startDate, endDate }, today)) {
    if (startDate > addDays(today, LOAN_MAX_ADVANCE_DAYS)) {
      return `You can book at most ${LOAN_MAX_ADVANCE_DAYS} days ahead.`;
    }
    return `A loan lasts at most ${LOAN_MAX_DAYS} days.`;
  }
  return null;
}

export function browserToday(): string {
  return todayUtc(Date.now());
}

// "2027-01-10" to "Jan 10, 2027", always in UTC so it matches the stored string.
export function formatDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

// A moment, in UTC so every viewer reads the same clock as the stored dates.
export function formatTimestamp(ms: number): string {
  return new Date(ms).toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
    timeZoneName: "short",
  });
}
