// Shared class strings, so every button, field, card and badge looks, moves
// and focuses the same. Movement uses `motion-safe:`, so it stops under
// `prefers-reduced-motion`.
const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2";
const buttonBase = `rounded-lg px-3.5 py-2 text-sm font-medium transition duration-150 ease-soft motion-safe:active:scale-[0.98] ${focusRing} disabled:cursor-not-allowed disabled:opacity-60`;

export const buttonClass = `${buttonBase} bg-brand-700 text-white shadow-sm hover:bg-brand-800 focus-visible:outline-brand-700`;

export const fieldClass = `rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 transition-colors duration-150 hover:border-stone-400 ${focusRing} focus-visible:outline-brand-700`;

export const secondaryButtonClass = `${buttonBase} border border-stone-300 bg-white text-stone-900 hover:border-stone-400 hover:bg-stone-100 focus-visible:outline-brand-700`;

export const dangerButtonClass = `${buttonBase} bg-red-700 text-white shadow-sm hover:bg-red-800 focus-visible:outline-red-700`;

export const linkClass = `font-medium text-brand-700 underline decoration-brand-300 underline-offset-4 transition-colors duration-150 hover:text-brand-800 hover:decoration-brand-700 ${focusRing} focus-visible:outline-brand-700`;

// No padding here, so each card sets its own without two `p-*` classes clashing.
export const cardClass = "rounded-card border border-stone-200 bg-white shadow-card";

// For a card that is (or holds) a link: it lifts a little on hover, and shows
// the focus ring of the link inside it.
export const interactiveCardClass = `${cardClass} transition duration-200 ease-soft hover:border-stone-300 hover:shadow-card-hover motion-safe:hover:-translate-y-0.5 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand-700`;

export const badgeClass = "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-sm font-medium ring-1 ring-inset";

// A label that wraps its field, and the short hint under a field. The hint
// sits outside the label (linked with `aria-describedby`), so the field's
// accessible name stays its label alone.
export const labelClass = "flex flex-col gap-1 text-sm font-medium text-stone-800";

export const hintClass = "text-xs text-stone-600";
