import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { buttonClass, cardClass, containerClass, linkClass } from "@/components/ui/styles";

export const metadata: Metadata = { title: "Page not found · LendLoop" };

// Any URL that matches no route, shown inside the normal header and footer.
export default function NotFound() {
  return (
    <main id="main" className={`${containerClass} py-10 sm:py-14`}>
      <div className={`${cardClass} mx-auto flex max-w-lg flex-col items-center gap-3 p-8 text-center`}>
        <span className="rounded-full bg-brand-50 p-3 text-brand-700">
          <Icon name="box" className="size-6" />
        </span>
        <h1 className="text-xl font-semibold text-stone-900">Page not found</h1>
        <p className="text-stone-600">This address leads nowhere. The link may be old, or mistyped.</p>
        <div className="mt-2 flex flex-wrap items-center justify-center gap-4">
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
