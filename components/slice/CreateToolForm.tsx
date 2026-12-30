"use client";

import { useMutation } from "convex/react";
import { useState, type FormEvent } from "react";
import { api } from "@/convex/_generated/api";
import { CATEGORY_LABELS, type ToolCategory } from "@/lib/categories";
import { errorMessage } from "@/lib/errorMessage";

const inputClass = "rounded-md border border-stone-300 bg-white px-2 py-1.5 text-sm";

export function CreateToolForm() {
  const createTool = useMutation(api.tools.create);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<ToolCategory>("power_tools");
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      // Owner and status are not sent: the server derives them.
      await createTool({ name, category, condition: "good", description: "" });
      setName("");
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-wrap items-end gap-3">
      <label className="flex flex-col gap-1 text-sm">
        Tool name
        <input
          className={inputClass}
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={80}
          required
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Category
        <select
          className={inputClass}
          value={category}
          onChange={(e) => setCategory(e.target.value as ToolCategory)}
        >
          {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" className="rounded-md bg-stone-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-stone-700">
        List tool
      </button>
      {error && (
        <p role="alert" className="w-full text-sm text-red-700">
          {error}
        </p>
      )}
    </form>
  );
}
