"use client";

import { SignInButton, UserButton } from "@clerk/nextjs";
import { Authenticated, AuthLoading, Unauthenticated, useQuery } from "convex/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CurrentUser } from "@/components/CurrentUser";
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

export function SiteHeader() {
  return (
    <header className="border-b border-stone-200 bg-white">
      <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
        <div className="flex items-center gap-5">
          <Link href="/" className="text-lg font-semibold">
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
            <UserButton />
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
    <nav aria-label="Main" className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
      {items.map((item) => {
        const current = pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={current ? "page" : undefined}
            className={current ? "font-semibold text-stone-900 underline underline-offset-4" : "text-stone-600 hover:text-stone-900"}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
