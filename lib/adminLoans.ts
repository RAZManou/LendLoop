// Pending requests per tool, for the "remove listing" dialog. The admin loan
// list is already in the browser, so this needs no extra backend query.
export function countPendingByTool(loans: { toolId: string; status: string }[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const loan of loans) {
    if (loan.status === "pending") {
      counts.set(loan.toolId, (counts.get(loan.toolId) ?? 0) + 1);
    }
  }
  return counts;
}
