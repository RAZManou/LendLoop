type WithStatus = { status: "pending" | "approved" | "declined" | "returned" };

// The three blocks of a loan list: what waits for an answer, what is out
// right now, and what is finished. The input order (newest first) is kept
// inside each block.
export function groupLoans<T extends WithStatus>(loans: T[]) {
  return {
    pending: loans.filter((loan) => loan.status === "pending"),
    approved: loans.filter((loan) => loan.status === "approved"),
    history: loans.filter((loan) => loan.status === "declined" || loan.status === "returned"),
  };
}
