"use client";

import { SignInButton, UserButton } from "@clerk/nextjs";
import { Authenticated, AuthLoading, Unauthenticated, useQuery } from "convex/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CurrentUser } from "@/components/CurrentUser";
import { LogoMark } from "@/components/ui/Logo";
import { buttonClass } from "@/components/ui/styles";
import { api } from "@/convex/_generated/api";

const NAV = [
  { href: "/tools", label: "All tools" },
  { href: "/listings", label: "My listings" },
  { href: "/requests", label: "My requests" },
  { href: "/incoming", label: "Incoming" },
  { href: "/notifications", label: "Notifications" },
] as const;

const ADMIN_NAV = { href: "/admin", label: "Admin" } as const;

// Clerk's unlayered styles remove the outline and beat Tailwind's layered
// utilities, so these need `!` (important) to apply.
const userButtonFocusClass = "rounded-full focus-visible:outline-2! focus-visible:outline-offset-2! focus-visible:outline-brand-700!";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-20 border-b border-stone-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <Link
            href="/"
            className="group flex items-center gap-2 rounded-lg text-lg font-semibold tracking-tight focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-700"
          >
            <LogoMark className="size-8 transition-transform duration-300 ease-soft motion-safe:group-hover:rotate-180" />
            LendLoop
          </Link>
          {/* Convex's auth components wait until Convex has validated the token,
              not just until Clerk has a session. */}
          <Authenticated>
            <MainNav />
          </Authenticated>
        </div>
        <AuthLoading>
          <span className="text-sm text-stone-500">Loading…</span>
        </AuthLoading>
        <Unauthenticated>
          <SignInButton mode="modal">
            <button type="button" className={buttonClass}>
              Sign in
            </button>
          </SignInButton>
        </Unauthenticated>
        <Authenticated>
          <div className="flex items-center gap-3">
            <CurrentUser />
            {/* Clerk's button shows no keyboard focus of its own, so it gets ours. */}
            <UserButton appearance={{ elements: { userButtonTrigger: userButtonFocusClass } }} />
          </div>
        </Authenticated>
      </div>
    </header>
  );
}

// The Admin link is UX only: Convex rejects `admin.*` calls from anyone whose
// stored role is not admin.
function MainNav() {
  const pathname = usePathname();
  const me = useQuery(api.users.current);
  const items = me?.role === "admin" ? [...NAV, ADMIN_NAV] : NAV;
  return (
    <nav aria-label="Main" className="flex flex-wrap gap-x-1 gap-y-1 text-sm">
      {items.map((item) => {
        const current = pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={current ? "page" : undefined}
            // The current page is underlined as well as colored, so it does
            // not rely on color alone.
            className={`rounded-md px-2.5 py-1.5 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-brand-700 ${
              current
                ? "bg-brand-50 font-semibold text-brand-800 underline decoration-brand-500 decoration-2 underline-offset-[6px]"
                : "text-stone-600 hover:bg-stone-100 hover:text-stone-900"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
