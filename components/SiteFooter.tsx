import Link from "next/link";
import { LogoMark } from "@/components/ui/Logo";

const REPO_URL = "https://github.com/RAZManou/LendLoop";

const footerLinkClass =
  "rounded-sm transition-colors duration-150 hover:text-stone-900 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700";

export function SiteFooter() {
  return (
    <footer className="border-t border-stone-200 bg-white">
      <div className="mx-auto flex max-w-4xl flex-col gap-4 px-4 py-6 text-sm text-stone-600 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <LogoMark className="size-6" />
          <p>
            <span className="font-medium text-stone-900">LendLoop</span> is a fictional demo. Every tool and neighbor
            here is made up.
          </p>
        </div>
        <nav aria-label="Footer" className="flex gap-4">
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
