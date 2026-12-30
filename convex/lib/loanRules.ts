import type { Doc } from "../_generated/dataModel";

// Pure rules for dates, transitions and availability. Nothing here reads the
// clock or the database: "today" is always passed in, so every rule can be
// unit-tested with fixed dates. All dates are UTC `YYYY-MM-DD` strings, which
// compare correctly as plain strings.

export const LOAN_MAX_DAYS = 30;
export const LOAN_MAX_ADVANCE_DAYS = 180;
export const MAX_PENDING_PER_BORROWER = 10;

const DAY_MS = 24 * 60 * 60 * 1000;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export type LoanStatus = Doc<"loans">["status"];
export type DateRange = { startDate: string; endDate: string };

export function todayUtc(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}

// The pattern alone would accept "2027-02-31", so we also round-trip the date.
export function isValidDate(value: string): boolean {
  if (!DATE_PATTERN.test(value)) {
    return false;
  }
  const [year = 0, month = 0, day = 0] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);
}

// The end date is inclusive, so 2027-01-10 to 2027-01-10 is one day.
export function lengthInDays(range: DateRange): number {
  return (Date.parse(range.endDate) - Date.parse(range.startDate)) / DAY_MS + 1;
}

export function areLoanDatesValid(range: DateRange, today: string): boolean {
  if (!isValidDate(range.startDate) || !isValidDate(range.endDate)) {
    return false;
  }
  return (
    range.startDate >= today &&
    range.endDate >= range.startDate &&
    lengthInDays(range) <= LOAN_MAX_DAYS &&
    range.startDate <= addDays(today, LOAN_MAX_ADVANCE_DAYS)
  );
}

// Inclusive on both ends: a loan ending on the 12th blocks a loan starting on the 12th.
export function overlaps(a: DateRange, b: DateRange): boolean {
  return a.startDate <= b.endDate && b.startDate <= a.endDate;
}

const TRANSITIONS: Record<LoanStatus, readonly LoanStatus[]> = {
  pending: ["approved", "declined"],
  approved: ["returned"],
  declined: [],
  returned: [],
};

export function canTransition(from: LoanStatus, to: LoanStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

// Overdue is derived, never stored. An approved loan is by definition not
// returned yet (returning it changes the status), so the status is enough.
// The end date is inclusive, so a loan is overdue from the day after it.
export function isOverdue(loan: DateRange & { status: LoanStatus }, today: string): boolean {
  return loan.status === "approved" && loan.endDate < today;
}

export function isCurrent(loan: DateRange & { status: LoanStatus }, today: string): boolean {
  return loan.status === "approved" && loan.startDate <= today && today <= loan.endDate;
}

export type Availability = {
  state: "available" | "on_loan" | "overdue";
  // The due date of the loan that holds the tool (on_loan and overdue only).
  until?: string;
  // The earliest upcoming booking (available only).
  nextBookingStart?: string;
};

// `approvedLoans` are the tool's approved loans. Declined and returned loans
// never matter here, and an upcoming booking does not make a tool unavailable today.
export function toolAvailabilityToday(
  approvedLoans: readonly (DateRange & { status: LoanStatus })[],
  today: string,
): Availability {
  const overdue = approvedLoans.filter((loan) => isOverdue(loan, today));
  if (overdue.length > 0) {
    return { state: "overdue", until: overdue.map((loan) => loan.endDate).sort()[0] };
  }
  const current = approvedLoans.filter((loan) => isCurrent(loan, today));
  if (current.length > 0) {
    return { state: "on_loan", until: current.map((loan) => loan.endDate).sort().at(-1) };
  }
  const upcoming = approvedLoans.filter((loan) => loan.status === "approved" && loan.startDate > today);
  if (upcoming.length > 0) {
    return { state: "available", nextBookingStart: upcoming.map((loan) => loan.startDate).sort()[0] };
  }
  return { state: "available" };
}
