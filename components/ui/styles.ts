// Shared class strings, so every button, field, card and badge looks, moves
// and focuses the same. Movement uses `motion-safe:`, so it stops under
// `prefers-reduced-motion`.
const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2";

// One width for the header, the footer and every page.
export const containerClass = "mx-auto w-full max-w-6xl px-4 sm:px-6";

const buttonBase = `inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition duration-150 ease-soft motion-safe:active:scale-[0.98] ${focusRing} disabled:cursor-not-allowed disabled:opacity-60`;

// A gradient from brand-600 to brand-700: white text passes AA on both ends.
export const buttonClass = `${buttonBase} bg-linear-to-b from-brand-600 to-brand-700 text-white shadow-button hover:from-brand-700 hover:to-brand-800 focus-visible:outline-brand-700`;

export const secondaryButtonClass = `${buttonBase} bg-white text-stone-800 shadow-xs ring-1 ring-inset ring-stone-300 hover:bg-stone-50 hover:ring-stone-400 focus-visible:outline-brand-700`;

// For quiet actions next to a primary one, and the header's menu button.
export const ghostButtonClass = `${buttonBase} text-stone-700 hover:bg-stone-900/5 hover:text-stone-900 focus-visible:outline-brand-700`;

export const dangerButtonClass = `${buttonBase} bg-red-700 text-white shadow-xs hover:bg-red-800 focus-visible:outline-red-700`;

// Text fields get a soft glow on focus instead of an outline. The border also
// turns brand-600, so the focus does not rely on the glow alone.
export const fieldClass =
  "min-h-11 rounded-field border border-stone-300 bg-white px-3.5 py-2 text-sm text-stone-900 shadow-xs transition duration-150 hover:border-stone-400 focus-visible:border-brand-600 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-600/20 aria-invalid:border-red-600";

export const linkClass = `rounded-sm font-semibold text-brand-700 underline decoration-brand-300 decoration-2 underline-offset-4 transition-colors duration-150 hover:text-brand-800 hover:decoration-brand-700 ${focusRing} focus-visible:outline-brand-700`;

// No padding here, so each card sets its own without two `p-*` classes clashing.
export const cardClass = "rounded-card bg-white shadow-card ring-1 ring-stone-900/5";

// For a card that is (or holds) a link: it lifts on hover, its edge turns
// terracotta, and it shows the focus ring of the link inside it. The ring
// follows the link only, so a focused button inside the card keeps its own.
export const interactiveCardClass = `${cardClass} transition duration-200 ease-soft hover:shadow-card-hover hover:ring-brand-300 motion-safe:hover:-translate-y-1 has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-brand-700`;

// The card's title link. Its ::after covers the whole card (which must be
// `relative`), so the card is one big click target and the link's name stays
// the title. Buttons and forms inside the card sit in a `relative` wrapper:
// positioned later in the page, they paint above the ::after and stay clickable.
export const stretchedLinkClass = "after:absolute after:inset-0 after:rounded-card focus-visible:outline-none";

export const badgeClass = "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset";

// A filter chip is a <label> around a visually hidden radio button. The
// checked chip is filled dark, not just recolored.
export const chipClass = `inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-sm font-medium text-stone-700 shadow-xs ring-1 ring-inset ring-stone-200 transition duration-150 hover:bg-stone-50 hover:ring-stone-300 has-checked:bg-stone-900 has-checked:text-white has-checked:ring-stone-900 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand-700`;

// A label that wraps its field, and the short hint under a field. The hint
// sits outside the label (linked with `aria-describedby`), so the field's
// accessible name stays its label alone.
export const labelClass = "flex flex-col gap-1.5 text-sm font-semibold text-stone-800";

export const hintClass = "text-xs text-stone-600";

// The heading and help text of a block inside a page ("Your tools", "Lent out"…).
export const sectionTitleClass = "text-xl font-bold tracking-tight text-stone-900";
export const sectionHelpClass = "mb-5 mt-1 max-w-prose text-sm text-stone-600";
