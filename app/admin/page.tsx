import type { Metadata } from "next";
import { SignedInGate } from "@/components/SignedInGate";
import { AdminAutomation } from "@/components/admin/AdminAutomation";
import { AdminGate } from "@/components/admin/AdminGate";
import { AdminListings } from "@/components/admin/AdminListings";
import { AdminLoans } from "@/components/admin/AdminLoans";
import { AdminUsers } from "@/components/admin/AdminUsers";
import { PageHeader } from "@/components/ui/PageHeader";
import { containerClass, linkClass } from "@/components/ui/styles";

export const metadata: Metadata = { title: "Admin · LendLoop" };

// The page is long, so it starts with links to its four blocks.
const SECTIONS = [
  { id: "admin-loans", label: "All loans" },
  { id: "admin-listings", label: "Listings" },
  { id: "admin-users", label: "Users" },
  { id: "admin-automation", label: "Automation" },
] as const;

export default function AdminPage() {
  return (
    <main id="main" className={`${containerClass} py-10 sm:py-14`}>
      <PageHeader icon="key" title="Admin">
        Moderate the platform: see every loan, remove a listing, mark trusted lenders, and replay failed automation events.
      </PageHeader>
      <SignedInGate>
        <AdminGate>
          <nav aria-label="Admin sections" className="mb-10 flex flex-wrap gap-x-5 gap-y-2 text-sm">
            {SECTIONS.map((section) => (
              <a key={section.id} href={`#${section.id}`} className={linkClass}>
                {section.label}
              </a>
            ))}
          </nav>
          <div className="grid gap-12">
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
