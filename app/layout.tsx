import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ConvexClientProvider } from "@/components/ConvexClientProvider";
import { SiteHeader } from "@/components/SiteHeader";
import "./globals.css";

export const metadata: Metadata = {
  title: "LendLoop",
  description: "Borrow and lend tools with your neighbors.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-stone-50 text-stone-900 antialiased">
        {/* ClerkProvider must wrap the Convex provider, which reads Clerk's auth state. */}
        <ClerkProvider>
          <ConvexClientProvider>
            {/* First tab stop: lets keyboard users skip the header. Hidden until focused. */}
            <a
              href="#main"
              className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-10 focus:rounded-md focus:bg-white focus:px-3 focus:py-1.5 focus:text-sm focus:font-medium focus:outline-2 focus:outline-stone-900"
            >
              Skip to main content
            </a>
            <SiteHeader />
            {children}
          </ConvexClientProvider>
        </ClerkProvider>
      </body>
    </html>
  );
}
