// The number of items next to a section heading. The parentheses are for
// screen readers, so the heading reads "Lent out (2)" and not "Lent out 2".
export function CountBadge({ count }: { count: number }) {
  return (
    <span className="inline-flex min-w-7 items-center justify-center rounded-full bg-stone-900/5 px-2 py-0.5 text-sm font-semibold tabular-nums text-stone-600">
      <span className="sr-only">(</span>
      {count}
      <span className="sr-only">)</span>
    </span>
  );
}
