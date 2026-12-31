"use client";

import { SignInButton } from "@clerk/nextjs";
import { Authenticated, Unauthenticated } from "convex/react";
import Link from "next/link";
import { PublicToolList } from "@/components/PublicToolList";
import { AvailabilityBadge } from "@/components/ui/AvailabilityBadge";
import { CategoryCover } from "@/components/ui/CategoryIcon";
import { Icon, type IconName } from "@/components/ui/Icon";
import {
  buttonClass,
  cardClass,
  containerClass,
  secondaryButtonClass,
  sectionHelpClass,
  sectionTitleClass,
} from "@/components/ui/styles";

const STEPS: { icon: IconName; title: string; text: string }[] = [
  {
    icon: "plusBox",
    title: "List a tool",
    text: "Add the drill or ladder you rarely use. It stays yours, and you decide who borrows it.",
  },
  {
    icon: "calendar",
    title: "Request dates",
    text: "Pick the days you need a tool. Its owner sees your request and can approve or decline it.",
  },
  {
    icon: "loop",
    title: "Borrow and bring it back",
    text: "You get a notification at each step, and a reminder if a tool is overdue. Then it is free for the next neighbor.",
  },
];

const PROMISES = ["Free between neighbors", "You approve every loan", "A reminder if a tool is late"];

export default function HomePage() {
  return (
    <main id="main">
      <section className="relative overflow-hidden">
        {/* Two blurred color blobs: decoration only. */}
        <div aria-hidden="true" className="pointer-events-none absolute -left-32 top-10 size-96 rounded-full bg-brand-200/40 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 top-40 size-80 rounded-full bg-accent-100/70 blur-3xl" />
        <div className={`${containerClass} relative grid items-center gap-12 py-16 sm:py-24 lg:grid-cols-[1.1fr_1fr]`}>
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-white/80 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-brand-800 shadow-xs ring-1 ring-inset ring-brand-200">
              <span className="size-1.5 rounded-full bg-brand-600" aria-hidden="true" />
              Your neighborhood tool shed
            </p>
            <h1 className="mt-5 text-5xl font-extrabold tracking-tight text-stone-900 sm:text-display">
              Borrow tools from your{" "}
              <span className="bg-linear-to-r from-brand-600 to-brand-800 bg-clip-text text-transparent">neighbors</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg text-stone-600">
              LendLoop lets neighbors lend the tools they rarely use. Need a ladder for one afternoon? Borrow it from
              someone nearby instead of buying one.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Unauthenticated>
                <SignInButton mode="modal">
                  <button type="button" className={`${buttonClass} px-5 py-3 text-base`}>
                    Sign in to borrow or lend
                  </button>
                </SignInButton>
                <a href="#how-it-works" className={`${secondaryButtonClass} px-5 py-3 text-base`}>
                  See how it works
                </a>
              </Unauthenticated>
              <Authenticated>
                <Link href="/tools" className={`group ${buttonClass} px-5 py-3 text-base`}>
                  Browse all tools
                  <Icon name="arrowRight" className="size-4 transition-transform duration-150 motion-safe:group-hover:translate-x-0.5" />
                </Link>
                <Link href="/listings" className={`${secondaryButtonClass} px-5 py-3 text-base`}>
                  List a tool
                </Link>
              </Authenticated>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm font-medium text-stone-700">
              {PROMISES.map((promise) => (
                <li key={promise} className="flex items-center gap-2">
                  <span className="inline-flex size-5 items-center justify-center rounded-full bg-accent-100 text-accent-700">
                    <Icon name="check" className="size-3.5" />
                  </span>
                  {promise}
                </li>
              ))}
            </ul>
          </div>
          <HeroPreview />
        </div>
      </section>

      <div className={`${containerClass} grid gap-20 pb-8`}>
        <section id="how-it-works" aria-labelledby="how-it-works-title">
          <h2 id="how-it-works-title" className={sectionTitleClass}>
            How it works
          </h2>
          <p className={sectionHelpClass}>Three steps, from a tool in your garage to a tool in a neighbor&apos;s hands.</p>
          <ol className="grid gap-5 sm:grid-cols-3">
            {STEPS.map((step, index) => (
              <li key={step.title} className={`${cardClass} relative overflow-hidden p-6`}>
                {/* The big number is decoration: the list already says which step it is. */}
                <span
                  aria-hidden="true"
                  className="absolute -top-3 right-3 text-8xl font-extrabold tracking-tighter text-stone-100"
                >
                  {index + 1}
                </span>
                <span className="relative inline-flex size-11 items-center justify-center rounded-xl bg-linear-to-br from-brand-600 to-brand-800 text-white shadow-button">
                  <Icon name={step.icon} className="size-5" />
                </span>
                <h3 className="relative mt-5 text-lg font-bold tracking-tight text-stone-900">{step.title}</h3>
                <p className="relative mt-1.5 text-sm text-stone-600">{step.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="available-tools">
          <h2 id="available-tools" className={sectionTitleClass}>
            Available tools
          </h2>
          <p className={sectionHelpClass}>Free to borrow today, listed by your neighbors.</p>
          <PublicToolList />
        </section>

        <Unauthenticated>
          <section
            aria-labelledby="lend-cta"
            className="relative overflow-hidden rounded-3xl bg-linear-to-br from-brand-700 via-brand-800 to-brand-900 px-6 py-12 text-center text-white shadow-card-hover sm:px-12"
          >
            <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-20 size-72 rounded-full bg-brand-500/30 blur-3xl" />
            <h2 id="lend-cta" className="relative text-3xl font-extrabold tracking-tight">
              Got a drill gathering dust?
            </h2>
            <p className="relative mx-auto mt-3 max-w-xl text-brand-100">
              Lend it to a neighbor for a weekend. It comes back, and you decide who borrows it.
            </p>
            <SignInButton mode="modal">
              <button
                type="button"
                className="relative mt-8 inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 font-semibold text-brand-800 shadow-sm transition duration-150 hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white motion-safe:active:scale-[0.98]"
              >
                Sign in to start lending
                <Icon name="arrowRight" className="size-4" />
              </button>
            </SignInButton>
          </section>
        </Unauthenticated>
      </div>
    </main>
  );
}

// A glimpse of the product next to the hero: a tool card, an approved
// request and a notification, slightly tilted. Pure decoration with made-up
// content, so screen readers skip it and phones do not show it.
function HeroPreview() {
  return (
    <div aria-hidden="true" className="relative mx-auto hidden h-96 w-full max-w-md sm:block">
      <div className={`${cardClass} absolute left-0 top-6 w-64 -rotate-6 overflow-hidden`}>
        <CategoryCover category="power_tools">
          <AvailabilityBadge availability={{ state: "available" }} />
        </CategoryCover>
        <div className="p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">Power tools</p>
          <p className="mt-1 font-bold text-stone-900">Cordless drill</p>
        </div>
      </div>
      <div className={`${cardClass} absolute right-0 top-32 w-64 rotate-3 p-4`}>
        <div className="flex items-center gap-3">
          <span className="inline-flex size-10 items-center justify-center rounded-xl bg-accent-50 text-accent-700">
            <Icon name="check" className="size-5" />
          </span>
          <div>
            <p className="text-sm font-bold text-stone-900">Request approved</p>
            <p className="text-xs text-stone-600">Extension ladder · Sat to Sun</p>
          </div>
        </div>
      </div>
      <div className={`${cardClass} absolute bottom-4 left-10 w-72 -rotate-2 p-4`}>
        <div className="flex items-center gap-3">
          <span className="inline-flex size-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
            <Icon name="bell" className="size-5" />
          </span>
          <div>
            <p className="text-sm font-bold text-stone-900">A neighbor asked for your tent</p>
            <p className="text-xs text-stone-600">Approve or decline in Incoming</p>
          </div>
        </div>
      </div>
    </div>
  );
}
