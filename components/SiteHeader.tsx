"use client";

import { SignInButton, UserButton } from "@clerk/nextjs";
import { Authenticated, AuthLoading, Unauthenticated, useQuery } from "convex/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import { CurrentUser } from "@/components/CurrentUser";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Logo } from "@/components/ui/Logo";
import { buttonClass, containerClass, ghostButtonClass } from "@/components/ui/styles";
import { api } from "@/convex/_generated/api";

type NavItem = { href: string; label: string; icon: IconName };

// The icons match each screen's `PageHeader`.
const NAV: NavItem[] = [
  { href: "/tools", label: "All tools", icon: "hammer" },
  { href: "/listings", label: "My listings", icon: "plusBox" },
  { href: "/requests", label: "My requests", icon: "calendar" },
  { href: "/incoming", label: "Incoming", icon: "inbox" },
  { href: "/notifications", label: "Notifications", icon: "bell" },
];

const ADMIN_NAV: NavItem = { href: "/admin", label: "Admin", icon: "key" };

// Clerk's unlayered styles remove the outline and beat Tailwind's layered
// utilities, so these need `!` (important) to apply.
const userButtonFocusClass = "rounded-full focus-visible:outline-2! focus-visible:outline-offset-2! focus-visible:outline-brand-700!";

const MOBILE_NAV_ID = "mobile-nav";

export function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);

  return (
    <header
      className="sticky top-0 z-20 border-b border-stone-900/5 bg-white/75 backdrop-blur-xl"
      // Esc closes the phone menu and puts the focus back on its button.
      onKeyDown={(event) => {
        if (event.key === "Escape" && menuOpen) {
          setMenuOpen(false);
          menuButton.current?.focus();
        }
      }}
    >
      <div className={`${containerClass} flex h-16 items-center justify-between gap-4`}>
        <div className="flex items-center gap-8">
          <Link
            href="/"
            className="group rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-700"
          >
            <Logo />
          </Link>
          {/* Convex's auth components wait until Convex has validated the token,
              not just until Clerk has a session. */}
          <Authenticated>
            <DesktopNav />
          </Authenticated>
        </div>
        <div className="flex items-center gap-3">
          <AuthLoading>
            <span className="text-sm text-stone-600">Loading…</span>
          </AuthLoading>
          <Unauthenticated>
            <SignInButton mode="modal">
              <button type="button" className={buttonClass}>
                Sign in
              </button>
            </SignInButton>
          </Unauthenticated>
          <Authenticated>
            {/* Hidden with CSS only: `CurrentUser` must stay mounted, because it creates the account row. */}
            <span className="hidden xl:inline">
              <CurrentUser />
            </span>
            <UserButton appearance={{ elements: { userButtonTrigger: userButtonFocusClass } }} />
            <button
              ref={menuButton}
              type="button"
              aria-label="Main menu"
              aria-expanded={menuOpen}
              aria-controls={MOBILE_NAV_ID}
              onClick={() => setMenuOpen((open) => !open)}
              className={`${ghostButtonClass} px-2.5 lg:hidden`}
            >
              <Icon name={menuOpen ? "x" : "menu"} className="size-5" />
            </button>
          </Authenticated>
        </div>
      </div>
      <Authenticated>{menuOpen && <MobileNav onNavigate={() => setMenuOpen(false)} />}</Authenticated>
    </header>
  );
}

// The Admin link is UX only: Convex rejects `admin.*` calls from anyone whose
// stored role is not admin.
function useNavItems() {
  const pathname = usePathname();
  const me = useQuery(api.users.current);
  const items = me?.role === "admin" ? [...NAV, ADMIN_NAV] : NAV;
  return items.map((item) => ({ ...item, current: pathname === item.href || pathname.startsWith(`${item.href}/`) }));
}

// Tabs in a pill-shaped bar. The current tab is a raised white pill, so it
// does not rely on color alone.
function DesktopNav() {
  const items = useNavItems();
  return (
    <nav aria-label="Main" className="hidden items-center gap-0.5 rounded-full bg-stone-900/4 p-1 ring-1 ring-inset ring-stone-900/5 lg:flex">
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={item.current ? "page" : undefined}
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm transition duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 ${
            item.current
              ? "bg-white font-semibold text-brand-800 shadow-sm ring-1 ring-stone-900/5"
              : "font-medium text-stone-600 hover:bg-white/70 hover:text-stone-900"
          }`}
        >
          <Icon name={item.icon} className={`size-4 ${item.current ? "text-brand-600" : ""}`} />
          {item.label}
        </Link>
      ))}
    </nav>
  );
}

// Below the `lg` breakpoint the tabs would wrap onto several rows, so they
// move into a panel under the header. The current item has a terracotta bar
// on its left as well as its color.
function MobileNav({ onNavigate }: { onNavigate: () => void }) {
  const items = useNavItems();
  return (
    <nav id={MOBILE_NAV_ID} aria-label="Main" className="border-t border-stone-900/5 bg-white lg:hidden">
      <ul className={`${containerClass} grid gap-1 py-3`}>
        {items.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={item.current ? "page" : undefined}
              className={`flex items-center gap-3 rounded-xl border-l-4 px-3 py-2.5 text-base transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-brand-700 ${
                item.current
                  ? "border-brand-600 bg-brand-50 font-semibold text-brand-800"
                  : "border-transparent font-medium text-stone-700 hover:bg-stone-100"
              }`}
            >
              <Icon name={item.icon} className="size-5" />
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
