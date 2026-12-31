// The LendLoop mark: two arrows that go out and come back, like a lent tool.
// `app/icon.svg` (the favicon) draws the same shape with fixed colors.
export function LogoMark({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" focusable="false" className={`shrink-0 ${className}`}>
      <rect width="32" height="32" rx="8" className="fill-brand-600" />
      <path
        d="M9 16a7 7 0 0 1 11.95-4.95M20.95 7.55v3.5h-3.5M23 16a7 7 0 0 1-11.95 4.95M11.05 24.45v-3.5h3.5"
        fill="none"
        stroke="white"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
