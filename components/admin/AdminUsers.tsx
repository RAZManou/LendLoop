"use client";

import { useMutation, useQuery } from "convex/react";
import { EmptyMessage, LoadingMessage } from "@/components/ui/StateMessage";
import { secondaryButtonClass } from "@/components/ui/styles";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useAction } from "@/lib/useAction";

export function AdminUsers() {
  const users = useQuery(api.admin.listUsers, {});

  return (
    <section aria-labelledby="admin-users">
      <h2 id="admin-users" className="mb-3 text-xl font-semibold">
        Users
      </h2>
      {users === undefined ? (
        <LoadingMessage>Loading users…</LoadingMessage>
      ) : users.length === 0 ? (
        <EmptyMessage>No users yet.</EmptyMessage>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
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
    <li className="rounded-lg border border-stone-200 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="font-medium">{displayName}</h3>
        {role === "admin" && (
          <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2.5 py-0.5 text-sm font-medium text-stone-800 ring-1 ring-inset ring-stone-300">
            <span aria-hidden="true">🛡</span>
            Admin
          </span>
        )}
      </div>
      <p className="mt-1 text-sm text-stone-600">{isTrustedLender ? "✓ Trusted lender" : "Not a trusted lender"}</p>
      <div className="mt-3">
        <button
          type="button"
          disabled={pending}
          aria-label={`${isTrustedLender ? "Revoke trusted lender from" : "Make trusted lender:"} ${displayName}`}
          onClick={() => void run(() => setTrustedLender({ userId: _id, trusted: !isTrustedLender }))}
          className={secondaryButtonClass}
        >
          {pending ? "Saving…" : isTrustedLender ? "Revoke trusted lender" : "Make trusted lender"}
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          ✕ {error}
        </p>
      )}
    </li>
  );
}
