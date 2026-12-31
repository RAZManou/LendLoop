"use client";

import { useMutation, useQuery } from "convex/react";
import { Icon } from "@/components/ui/Icon";
import { EmptyMessage, LoadingMessage, ResultMessage } from "@/components/ui/StateMessage";
import { TrustedBadge } from "@/components/ui/TrustedBadge";
import { badgeClass, cardClass, secondaryButtonClass, sectionHelpClass, sectionTitleClass } from "@/components/ui/styles";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useAction } from "@/lib/useAction";

export function AdminUsers() {
  const users = useQuery(api.admin.listUsers, {});

  return (
    <section aria-labelledby="admin-users">
      <h2 id="admin-users" className={sectionTitleClass}>
        Users
      </h2>
      <p className={sectionHelpClass}>
        Every account on the platform. The Trusted lender badge shows next to a lender&apos;s tools, so neighbors know an admin
        vouches for them. It changes nothing else.
      </p>
      {users === undefined ? (
        <LoadingMessage>Loading users…</LoadingMessage>
      ) : users.length === 0 ? (
        <EmptyMessage>No users yet. A neighbor appears here the first time they sign in.</EmptyMessage>
      ) : (
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {users.map((user) => (
            <UserItem key={user._id} {...user} />
          ))}
        </ul>
      )}
    </section>
  );
}

function UserItem({
  _id,
  displayName,
  role,
  isTrustedLender,
}: {
  _id: Id<"users">;
  displayName: string;
  role: "user" | "admin";
  isTrustedLender: boolean;
}) {
  const setTrustedLender = useMutation(api.admin.setTrustedLender);
  const { run, pending, error } = useAction();

  return (
    <li className={`${cardClass} flex flex-col p-5`}>
      <div className="flex gap-3">
        {/* The first letter of the name, as an avatar: the name is written next to it. */}
        <span
          aria-hidden="true"
          className="inline-flex size-11 shrink-0 items-center justify-center self-start rounded-full bg-linear-to-br from-brand-100 to-brand-200 text-base font-bold text-brand-800 ring-1 ring-inset ring-brand-200"
        >
          {displayName.trim().charAt(0).toUpperCase() || "?"}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-lg font-bold tracking-tight break-words text-stone-900">{displayName}</h3>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {role === "admin" && (
              <span className={`${badgeClass} bg-stone-100 text-stone-800 ring-stone-300`}>
                <Icon name="key" className="size-3.5" />
                Admin
              </span>
            )}
            {isTrustedLender ? <TrustedBadge /> : <span className="text-sm text-stone-600">Not a trusted lender</span>}
          </div>
        </div>
      </div>
      <div className="mt-auto pt-5">
        <button
          type="button"
          disabled={pending}
          aria-label={`${isTrustedLender ? "Revoke trusted lender from" : "Make trusted lender:"} ${displayName}`}
          onClick={() => void run(() => setTrustedLender({ userId: _id, trusted: !isTrustedLender }))}
          className={secondaryButtonClass}
        >
          <Icon name={isTrustedLender ? "x" : "shield"} className="size-4" />
          {pending ? "Saving…" : isTrustedLender ? "Revoke trusted lender" : "Make trusted lender"}
        </button>
      </div>
      {error && (
        <div className="mt-2">
          <ResultMessage ok={false}>{error}</ResultMessage>
        </div>
      )}
    </li>
  );
}
