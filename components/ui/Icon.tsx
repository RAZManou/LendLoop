import type { ReactNode } from "react";

// A small hand-drawn icon set (24×24, stroked with the text color), so no
// icon library is needed. Icons are always decorative: the text next to them
// carries the meaning, so screen readers skip them.
const PATHS = {
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  x: <path d="M6 6l12 12M18 6L6 18" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  alert: <path d="M12 4l9 16H3zM12 10v4M12 17.5h.01" />,
  hourglass: <path d="M7 4h10M7 20h10M8 4c0 4 8 5 8 8s-8 4-8 8M16 4c0 4-8 5-8 8s8 4 8 8" />,
  undo: <path d="M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" />,
  plusBox: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <path d="M12 8.5v7M8.5 12h7" />
    </>
  ),
  calendar: (
    <>
      <rect x="3.5" y="5.5" width="17" height="15" rx="2.5" />
      <path d="M3.5 10h17M8 3.5v4M16 3.5v4" />
    </>
  ),
  // The two arrows of the logo: a tool goes out and comes back.
  loop: <path d="M5.5 12a6.5 6.5 0 0 1 11.1-4.6M16.6 4.4v3h-3M18.5 12a6.5 6.5 0 0 1-11.1 4.6M7.4 19.6v-3h3" />,
  arrowRight: <path d="M5 12h14M13 6l6 6-6 6" />,
  inbox: <path d="M4 13.5L6.5 5.5h11l2.5 8v5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5zM4 13.5h4.5l1.5 2.5h4l1.5-2.5H20" />,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof PATHS;

export function Icon({ name, className = "size-4" }: { name: IconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={`shrink-0 ${className}`}
    >
      {PATHS[name]}
    </svg>
  );
}
