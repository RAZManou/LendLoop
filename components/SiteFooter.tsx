import Link from "next/link";
import { Logo } from "@/components/ui/Logo";
import { containerClass } from "@/components/ui/styles";

const REPO_URL = "https://github.com/RAZManou/LendLoop";

const footerLinkClass =
  "rounded-sm font-medium transition-colors duration-150 hover:text-stone-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700";

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-stone-900/5 bg-white/60">
      <div className={`${containerClass} flex flex-col gap-6 py-8 text-sm text-stone-600 sm:flex-row sm:items-center sm:justify-between`}>
        <div className="flex flex-col gap-2">
          <Logo markClassName="size-7" textClassName="text-base" />
          <p>A fictional demo. Every tool and neighbor here is made up.</p>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2">
          <Link href="/" className={footerLinkClass}>
            Home
          </Link>
          <Link href="/#how-it-works" className={footerLinkClass}>
            How it works
          </Link>
          <a href={REPO_URL} className={footerLinkClass}>
            Source code
          </a>
        </nav>
      </div>
    </footer>
  );
}
