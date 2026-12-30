"use client";

import { useState, type FormEvent } from "react";
import { buttonClass, fieldClass, secondaryButtonClass } from "@/components/ui/styles";
import { CATEGORY_LABELS, CONDITION_LABELS, type ToolCategory, type ToolCondition } from "@/lib/categories";
import { describeToolProblem } from "@/lib/toolForm";
import { useAction } from "@/lib/useAction";
import { TOOL_DESCRIPTION_MAX, TOOL_NAME_MAX } from "@/convex/lib/validators";

export type ToolValues = {
  name: string;
  category: ToolCategory;
  condition: ToolCondition;
  description: string;
};

const EMPTY: ToolValues = { name: "", category: "power_tools", condition: "good", description: "" };

// One form for "list a tool" and "edit a tool". The owner and the status are
// never fields: the server derives them from the caller.
export function ToolForm({
  initial = EMPTY,
  submitLabel,
  resetOnSuccess = false,
  onSubmit,
  onCancel,
}: {
  initial?: ToolValues;
  submitLabel: string;
  resetOnSuccess?: boolean;
  onSubmit: (values: ToolValues) => Promise<unknown>;
  onCancel?: () => void;
}) {
  const [values, setValues] = useState<ToolValues>(initial);
  const [done, setDone] = useState(false);
  const { run, pending, error } = useAction();
  const problem = describeToolProblem(values.name, values.description);
  const touched = values.name !== "" || values.description !== "";
  const showProblem = touched && problem !== null;
  const describedBy = showProblem ? "tool-problem" : undefined;

  function set<K extends keyof ToolValues>(key: K, value: ToolValues[K]) {
    setDone(false);
    setValues((current) => ({ ...current, [key]: value }));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (problem !== null) {
      return;
    }
    const ok = await run(() => onSubmit(values));
    if (ok) {
      setDone(true);
      if (resetOnSuccess) {
        setValues(EMPTY);
      }
    }
  }

  return (
    <form onSubmit={submit} noValidate className="grid max-w-xl gap-4">
      <label className="flex flex-col gap-1 text-sm font-medium">
        Name
        <input
          required
          maxLength={TOOL_NAME_MAX}
          value={values.name}
          onChange={(e) => set("name", e.target.value)}
          aria-invalid={showProblem}
          aria-describedby={describedBy}
          className={fieldClass}
        />
      </label>
      <div className="flex flex-wrap gap-4">
        <label className="flex flex-col gap-1 text-sm font-medium">
          Category
          <select value={values.category} onChange={(e) => set("category", e.target.value as ToolCategory)} className={fieldClass}>
            {(Object.keys(CATEGORY_LABELS) as ToolCategory[]).map((key) => (
              <option key={key} value={key}>
                {CATEGORY_LABELS[key]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Condition
          <select value={values.condition} onChange={(e) => set("condition", e.target.value as ToolCondition)} className={fieldClass}>
            {(Object.keys(CONDITION_LABELS) as ToolCondition[]).map((key) => (
              <option key={key} value={key}>
                {CONDITION_LABELS[key]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Description (optional)
        <textarea
          rows={3}
          value={values.description}
          onChange={(e) => set("description", e.target.value)}
          aria-describedby={describedBy}
          className={fieldClass}
        />
        <span className="text-xs font-normal text-stone-500">
          {values.description.length} / {TOOL_DESCRIPTION_MAX}
        </span>
      </label>
      {/* Always mounted, so screen readers announce the text when it changes. */}
      <div aria-live="polite" className="min-h-5 text-sm text-red-700">
        {showProblem && <p id="tool-problem">{problem}</p>}
      </div>
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={pending || problem !== null} className={buttonClass}>
          {pending ? "Saving…" : submitLabel}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} className={secondaryButtonClass}>
            Cancel
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          ✕ {error}
        </p>
      )}
      {done && !error && (
        <p role="status" className="text-sm text-green-800">
          ✓ Saved.
        </p>
      )}
    </form>
  );
}
