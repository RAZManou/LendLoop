import { describe, expect, test } from "vitest";
import {
  addDays,
  areLoanDatesValid,
  canTransition,
  isOverdue,
  isValidDate,
  lengthInDays,
  overlaps,
  toolAvailabilityToday,
  todayUtc,
  type LoanStatus,
} from "../../convex/lib/loanRules";

const TODAY = "2027-01-10";

describe("dates", () => {
  test("todayUtc uses the UTC date, not the local one", () => {
    // 23:30 UTC on the 10th is already the 11th in UTC+2, but it is still the 10th here.
    expect(todayUtc(Date.UTC(2027, 0, 10, 23, 30))).toBe("2027-01-10");
    expect(todayUtc(Date.UTC(2027, 0, 11, 0, 0))).toBe("2027-01-11");
  });

  test.each([
    ["2027-01-10", true],
    ["2028-02-29", true],
    ["2027-02-29", false],
    ["2027-02-31", false],
    ["2027-13-01", false],
    ["2027-1-10", false],
    ["10/01/2027", false],
    ["2027-01-10T00:00:00Z", false],
    ["", false],
  ])("isValidDate(%s) is %s", (value, expected) => {
    expect(isValidDate(value)).toBe(expected);
  });

  test("addDays crosses month and year boundaries", () => {
    expect(addDays("2027-12-31", 1)).toBe("2028-01-01");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });

  test("the end date is inclusive", () => {
    expect(lengthInDays({ startDate: "2027-01-10", endDate: "2027-01-10" })).toBe(1);
    expect(lengthInDays({ startDate: "2027-01-10", endDate: "2027-01-12" })).toBe(3);
  });
});

describe("areLoanDatesValid", () => {
  const check = (startDate: string, endDate: string) => areLoanDatesValid({ startDate, endDate }, TODAY);

  test("accepts today, a single day and a future range", () => {
    expect(check("2027-01-10", "2027-01-10")).toBe(true);
    expect(check("2027-01-15", "2027-01-20")).toBe(true);
  });

  test("rejects a start in the past", () => {
    expect(check("2027-01-09", "2027-01-12")).toBe(false);
  });

  test("rejects a reversed range", () => {
    expect(check("2027-01-12", "2027-01-11")).toBe(false);
  });

  test("allows 30 days and rejects 31", () => {
    expect(check("2027-01-10", "2027-02-08")).toBe(true);
    expect(check("2027-01-10", "2027-02-09")).toBe(false);
  });

  test("allows a start 180 days out and rejects 181", () => {
    expect(check(addDays(TODAY, 180), addDays(TODAY, 181))).toBe(true);
    expect(check(addDays(TODAY, 181), addDays(TODAY, 182))).toBe(false);
  });

  test("rejects malformed and impossible dates", () => {
    expect(check("2027-02-30", "2027-03-01")).toBe(false);
    expect(check("tomorrow", "2027-03-01")).toBe(false);
  });
});

describe("overlaps", () => {
  const range = (startDate: string, endDate: string) => ({ startDate, endDate });

  test.each([
    [range("2027-01-10", "2027-01-12"), range("2027-01-12", "2027-01-14"), true],
    [range("2027-01-10", "2027-01-12"), range("2027-01-13", "2027-01-14"), false],
    [range("2027-01-10", "2027-01-20"), range("2027-01-12", "2027-01-14"), true],
    [range("2027-01-12", "2027-01-14"), range("2027-01-10", "2027-01-11"), false],
  ])("%j vs %j is %s", (a, b, expected) => {
    expect(overlaps(a, b)).toBe(expected);
    expect(overlaps(b, a)).toBe(expected);
  });
});

describe("canTransition", () => {
  const all: LoanStatus[] = ["pending", "approved", "declined", "returned"];
  const allowed = new Set(["pending>approved", "pending>declined", "approved>returned"]);

  test.each(all.flatMap((from) => all.map((to) => [from, to] as const)))("%s -> %s", (from, to) => {
    expect(canTransition(from, to)).toBe(allowed.has(`${from}>${to}`));
  });
});

describe("overdue and availability", () => {
  const approved = (startDate: string, endDate: string) => ({ status: "approved" as const, startDate, endDate });

  test("a loan is overdue the day after its end date, not on it", () => {
    expect(isOverdue(approved("2027-01-05", "2027-01-10"), TODAY)).toBe(false);
    expect(isOverdue(approved("2027-01-05", "2027-01-09"), TODAY)).toBe(true);
  });

  test("only approved loans can be overdue", () => {
    expect(isOverdue({ status: "returned", startDate: "2027-01-01", endDate: "2027-01-02" }, TODAY)).toBe(false);
  });

  test("no loans means available", () => {
    expect(toolAvailabilityToday([], TODAY)).toEqual({ state: "available" });
  });

  test("a loan covering today means on loan until its end date", () => {
    expect(toolAvailabilityToday([approved("2027-01-08", "2027-01-12")], TODAY)).toEqual({
      state: "on_loan",
      until: "2027-01-12",
    });
  });

  test("a loan ending today is still on loan", () => {
    expect(toolAvailabilityToday([approved("2027-01-08", "2027-01-10")], TODAY).state).toBe("on_loan");
  });

  test("an upcoming booking leaves the tool available and reports the next start", () => {
    expect(
      toolAvailabilityToday([approved("2027-02-01", "2027-02-03"), approved("2027-01-20", "2027-01-22")], TODAY),
    ).toEqual({ state: "available", nextBookingStart: "2027-01-20" });
  });

  test("an overdue loan wins over a current one", () => {
    expect(
      toolAvailabilityToday([approved("2027-01-01", "2027-01-05"), approved("2027-01-09", "2027-01-12")], TODAY),
    ).toEqual({ state: "overdue", until: "2027-01-05" });
  });
});
