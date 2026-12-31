import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import type { ReactNode } from "react";
import { ConvexClientProvider } from "@/components/ConvexClientProvider";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import "./globals.css";

// Downloaded at build time and served from our own domain: the browser never
// calls Google, and the CSP needs no change.
const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta", display: "swap" });

export const metadata: Metadata = {
  title: "LendLoop",
  description: "Borrow and lend tools with your neighbors.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={jakarta.variable}>
      <body className="flex min-h-dvh flex-col bg-stone-50 font-sans text-stone-900 antialiased">
        {/* ClerkProvider must wrap the Convex provider, which reads Clerk's auth state. */}
        <ClerkProvider>
          <ConvexClientProvider>
            {/* First tab stop: lets keyboard users skip the header. Hidden until
                focused, and above the sticky header (z-20). */}
            <a
              href="#main"
              className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-30 focus:rounded-lg focus:bg-white focus:px-3 focus:py-1.5 focus:text-sm focus:font-medium focus:outline-2 focus:outline-brand-700"
            >
              Skip to main content
            </a>
            <SiteHeader />
            {/* Grows to fill the screen, so the footer stays at the bottom of short pages. */}
            <div className="flex-1">{children}</div>
            <SiteFooter />
          </ConvexClientProvider>
        </ClerkProvider>
      </body>
    </html>
  );
}
