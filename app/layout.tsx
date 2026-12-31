import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ConvexClientProvider } from "@/components/ConvexClientProvider";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import "./globals.css";

export const metadata: Metadata = {
  title: "LendLoop",
  description: "Borrow and lend tools with your neighbors.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="flex min-h-dvh flex-col bg-stone-50 font-sans text-stone-900 antialiased">
        {/* ClerkProvider must wrap the Convex provider, which reads Clerk's auth state. */}
        <ClerkProvider>
          <ConvexClientProvider>
            {/* First tab stop: lets keyboard users skip the header. Hidden until
                focused, and above the sticky header (z-20). */}
            <a
              href="#main"
              className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-30 focus:rounded-md focus:bg-white focus:px-3 focus:py-1.5 focus:text-sm focus:font-medium focus:outline-2 focus:outline-brand-700"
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
