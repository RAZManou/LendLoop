"use client";

import { useMutation, useQuery } from "convex/react";
import { useState, type FormEvent } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { CATEGORY_LABELS } from "@/lib/categories";
import { errorMessage } from "@/lib/errorMessage";

export function ToolsToBorrow() {
  const tools = useQuery(api.tools.listActive, {});

  if (tools === undefined) {
    return <p className="text-stone-500">Loading tools…</p>;
  }
  // Your own tools come back too (`isOwner`), but you cannot borrow them.
  const others = tools.filter((tool) => !tool.isOwner);
  if (others.length === 0) {
    return <p className="text-stone-500">No tools from other neighbors yet.</p>;
  }
  return (
    <ul className="grid gap-3">
      {others.map((tool) => (
        <li key={tool._id} className="rounded-lg border border-stone-200 bg-white p-4">
          <p className="font-medium">
            {tool.name} <span className="text-sm font-normal text-stone-600">· {CATEGORY_LABELS[tool.category]}</span>
          </p>
          <p className="text-sm text-stone-600">
            From {tool.ownerName} · {tool.availability.state.replace("_", " ")}
          </p>
          <RequestForm toolId={tool._id} />
        </li>
      ))}
    </ul>
  );
}

function RequestForm({ toolId }: { toolId: Id<"tools"> }) {
  const request = useMutation(api.loans.request);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setMessage(null);
    try {
      // The borrower is the caller and "today" is the server's: neither is sent.
      await request({ toolId, startDate, endDate });
      setMessage({ ok: true, text: "Request sent." });
    } catch (e) {
      setMessage({ ok: false, text: errorMessage(e) });
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-3 flex flex-wrap items-end gap-3">
      <label className="flex flex-col gap-1 text-sm">
        From
        <input type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} className="rounded-md border border-stone-300 px-2 py-1" />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        To
        <input type="date" required value={endDate} onChange={(e) => setEndDate(e.target.value)} className="rounded-md border border-stone-300 px-2 py-1" />
      </label>
      <button type="submit" className="rounded-md bg-stone-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-stone-700">
        Request
      </button>
      {message && (
        <p role={message.ok ? "status" : "alert"} className={`w-full text-sm ${message.ok ? "text-green-800" : "text-red-700"}`}>
          {message.text}
        </p>
      )}
    </form>
  );
}
