import Link from "next/link";
import { LogoMark } from "@/components/ui/Logo";

const REPO_URL = "https://github.com/RAZManou/LendLoop";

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
          <Link href="/" className="hover:text-stone-900 hover:underline">
            Home
          </Link>
          <Link href="/#how-it-works" className="hover:text-stone-900 hover:underline">
            How it works
          </Link>
          <a href={REPO_URL} className="hover:text-stone-900 hover:underline">
            Source code
          </a>
        </nav>
      </div>
    </footer>
  );
}
