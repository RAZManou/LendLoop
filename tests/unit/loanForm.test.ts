import { describe, expect, it } from "vitest";
import { describeDateProblem, formatDate } from "../../lib/loanForm";

const TODAY = "2027-01-10";

describe("describeDateProblem", () => {
  it("accepts a valid range", () => {
    expect(describeDateProblem("2027-01-12", "2027-01-15", TODAY)).toBeNull();
  });

  it("accepts a one-day loan starting today", () => {
    expect(describeDateProblem(TODAY, TODAY, TODAY)).toBeNull();
  });

  it("asks for both dates", () => {
    expect(describeDateProblem("", "2027-01-15", TODAY)).toMatch(/start and an end/);
    expect(describeDateProblem("2027-01-12", "", TODAY)).toMatch(/start and an end/);
  });

  it("rejects a start in the past", () => {
    expect(describeDateProblem("2027-01-09", "2027-01-12", TODAY)).toMatch(/past/);
  });

  it("rejects an end before the start", () => {
    expect(describeDateProblem("2027-01-15", "2027-01-12", TODAY)).toMatch(/on or after/);
  });

  it("rejects a loan longer than 30 days", () => {
    expect(describeDateProblem("2027-01-10", "2027-02-10", TODAY)).toMatch(/30 days/);
  });

  it("rejects a start more than 180 days ahead", () => {
    expect(describeDateProblem("2027-12-01", "2027-12-03", TODAY)).toMatch(/180 days/);
  });
});

describe("formatDate", () => {
  it("formats the stored string without a timezone shift", () => {
    expect(formatDate("2027-01-10")).toBe("Jan 10, 2027");
  });
});
