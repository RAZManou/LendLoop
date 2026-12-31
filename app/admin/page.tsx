import type { Metadata } from "next";
import { SignedInGate } from "@/components/SignedInGate";
import { AdminAutomation } from "@/components/admin/AdminAutomation";
import { AdminGate } from "@/components/admin/AdminGate";
import { AdminListings } from "@/components/admin/AdminListings";
import { AdminLoans } from "@/components/admin/AdminLoans";
import { AdminUsers } from "@/components/admin/AdminUsers";
import { PageHeader } from "@/components/ui/PageHeader";
import { Icon } from "@/components/ui/Icon";
import { containerClass } from "@/components/ui/styles";

export const metadata: Metadata = { title: "Admin · LendLoop" };

// The page is long, so it starts with links to its four blocks. They look
// like the filter chips, without the checked state.
const ghostChipClass =
  "inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-sm font-medium text-stone-700 shadow-xs ring-1 ring-inset ring-stone-200 transition duration-150 hover:bg-stone-50 hover:text-stone-900 hover:ring-stone-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700";
const SECTIONS = [
  { id: "admin-loans", label: "All loans", icon: "calendar" },
  { id: "admin-listings", label: "Listings", icon: "grid" },
  { id: "admin-users", label: "Users", icon: "user" },
  { id: "admin-automation", label: "Automation", icon: "loop" },
] as const;

export default function AdminPage() {
  return (
    <main id="main" className={`${containerClass} py-10 sm:py-14`}>
      <PageHeader icon="key" title="Admin">
        Moderate the platform: see every loan, remove a listing, mark trusted lenders, and replay failed automation events.
      </PageHeader>
      <SignedInGate>
        <AdminGate>
          <nav aria-label="Admin sections" className="mb-12 flex flex-wrap gap-2">
            {SECTIONS.map((section) => (
              <a key={section.id} href={`#${section.id}`} className={ghostChipClass}>
                <Icon name={section.icon} className="size-4 text-stone-500" />
                {section.label}
              </a>
            ))}
          </nav>
          <div className="grid gap-16">
            <AdminLoans />
            <AdminListings />
            <AdminUsers />
            <AdminAutomation />
          </div>
        </AdminGate>
      </SignedInGate>
    </main>
  );
}
