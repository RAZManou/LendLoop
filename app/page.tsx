"use client";

import { SignInButton } from "@clerk/nextjs";
import { Authenticated, Unauthenticated } from "convex/react";
import Link from "next/link";
import { PublicToolList } from "@/components/PublicToolList";
import { Icon, type IconName } from "@/components/ui/Icon";
import { LogoMark } from "@/components/ui/Logo";
import { buttonClass, cardClass, secondaryButtonClass } from "@/components/ui/styles";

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

export default function HomePage() {
  return (
    <main id="main">
      <section className="relative overflow-hidden border-b border-stone-200 bg-linear-to-b from-brand-50 to-stone-50">
        {/* A large, faint copy of the mark: decoration only. */}
        <LogoMark className="pointer-events-none absolute -right-16 -top-10 size-72 rotate-12 opacity-[0.07]" />
        <div className="relative mx-auto max-w-4xl px-4 py-14 sm:py-20">
          <p className="text-sm font-semibold uppercase tracking-wider text-brand-700">Your neighborhood tool shed</p>
          <h1 className="mt-3 max-w-2xl text-4xl font-bold tracking-tight text-stone-900 sm:text-display">
            Borrow tools from your neighbors
          </h1>
          <p className="mt-4 max-w-prose text-lg text-stone-600">
            LendLoop lets neighbors lend the tools they rarely use. Need a ladder for one afternoon? Borrow it from
            someone nearby instead of buying one.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Unauthenticated>
              <SignInButton mode="modal">
                <button type="button" className={buttonClass}>
                  Sign in to borrow or lend
                </button>
              </SignInButton>
              <a href="#how-it-works" className={`inline-block ${secondaryButtonClass}`}>
                See how it works
              </a>
            </Unauthenticated>
            <Authenticated>
              <Link href="/tools" className={`group inline-flex items-center gap-2 ${buttonClass}`}>
                Browse all tools
                <Icon name="arrowRight" className="size-4 transition-transform duration-150 motion-safe:group-hover:translate-x-0.5" />
              </Link>
              <Link href="/listings" className={`inline-block ${secondaryButtonClass}`}>
                List a tool
              </Link>
            </Authenticated>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-4xl px-4 py-12">
        <section id="how-it-works" aria-labelledby="how-it-works-title">
          <h2 id="how-it-works-title" className="text-xl font-semibold">
            How it works
          </h2>
          <p className="mt-1 text-stone-600">Three steps, from a tool in your garage to a tool in a neighbor&apos;s hands.</p>
          <ol className="mt-6 grid gap-4 sm:grid-cols-3">
            {STEPS.map((step, index) => (
              <li key={step.title} className={`${cardClass} p-5`}>
                <div className="flex items-center gap-3">
                  <span className="rounded-lg bg-accent-50 p-2 text-accent-700">
                    <Icon name={step.icon} className="size-5" />
                  </span>
                  <span className="text-sm font-medium text-stone-500">Step {index + 1}</span>
                </div>
                <h3 className="mt-4 font-semibold text-stone-900">{step.title}</h3>
                <p className="mt-1 text-sm text-stone-600">{step.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="available-tools" className="mt-14">
          <h2 id="available-tools" className="text-xl font-semibold">
            Available tools
          </h2>
          <p className="mb-5 mt-1 text-stone-600">Free to borrow today, listed by your neighbors.</p>
          <PublicToolList />
        </section>
      </div>
    </main>
  );
}
