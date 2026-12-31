// The LendLoop mark: two arrows that go out and come back, like a lent tool,
// on a terracotta tile. The tile is a CSS gradient rather than an SVG one, so
// two logos on a page never clash over a gradient ID. `app/icon.svg` (the
// favicon) draws the same mark with fixed colors.
// Inside a `group` (the header link), the arrows turn on hover.
export function LogoMark({ className = "size-9" }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-[30%] bg-linear-to-br from-brand-500 via-brand-600 to-brand-800 shadow-button ring-1 ring-inset ring-white/20 ${className}`}
    >
      <svg viewBox="0 0 32 32" focusable="false" className="size-[70%] transition-transform duration-500 ease-soft motion-safe:group-hover:rotate-180">
        <path
          d="M8.5 16a7.5 7.5 0 0 1 12.8-5.3M21.3 6.2v4.5h-4.5M23.5 16a7.5 7.5 0 0 1-12.8 5.3M10.7 25.8v-4.5h4.5"
          fill="none"
          stroke="white"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

// The mark and the name. "Loop" is in the brand color (brand-700, 6.4:1 on
// white), so the name reads as two words without a space.
export function Logo({ markClassName, textClassName = "text-xl" }: { markClassName?: string; textClassName?: string }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark className={markClassName} />
      <span className={`font-extrabold tracking-tight text-stone-900 ${textClassName}`}>
        Lend<span className="text-brand-700">Loop</span>
      </span>
    </span>
  );
}
