import type { Metadata } from "next";
import { SignedInGate } from "@/components/SignedInGate";
import { AdminAutomation } from "@/components/admin/AdminAutomation";
import { AdminGate } from "@/components/admin/AdminGate";
import { AdminListings } from "@/components/admin/AdminListings";
import { AdminLoans } from "@/components/admin/AdminLoans";
import { AdminUsers } from "@/components/admin/AdminUsers";

export const metadata: Metadata = { title: "Admin · LendLoop" };

export default function AdminPage() {
  return (
    <main id="main" className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="text-3xl font-bold">Admin</h1>
      <p className="mt-2 mb-6 max-w-prose text-stone-600">Moderate the platform: see every loan, remove a listing, mark trusted lenders, and replay failed automation events.</p>
      <SignedInGate>
        <AdminGate>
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
