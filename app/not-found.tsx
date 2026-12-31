import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { buttonClass, cardClass, containerClass, linkClass } from "@/components/ui/styles";

export const metadata: Metadata = { title: "Page not found · LendLoop" };

// Any URL that matches no route, shown inside the normal header and footer.
export default function NotFound() {
  return (
    <main id="main" className={`${containerClass} py-10 sm:py-14`}>
      <div className={`${cardClass} mx-auto flex max-w-lg flex-col items-center p-8 text-center sm:p-10`}>
        <span className="inline-flex size-14 items-center justify-center rounded-2xl bg-linear-to-br from-brand-50 to-brand-100 text-brand-700 shadow-xs ring-1 ring-inset ring-brand-200/60">
          <Icon name="box" className="size-7" />
        </span>
        <p className="mt-5 text-xs font-semibold uppercase tracking-wider text-brand-700">Error 404</p>
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-stone-900">Page not found</h1>
        <p className="mt-2 text-stone-600">This address leads nowhere. The link may be old, or mistyped.</p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-4">
          <Link href="/tools" className={buttonClass}>
            Browse all tools
          </Link>
          <Link href="/" className={linkClass}>
            Back to the home page
          </Link>
        </div>
      </div>
    </main>
  );
}
