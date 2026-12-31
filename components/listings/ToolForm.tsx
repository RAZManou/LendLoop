"use client";

import { useId, useState, type FormEvent } from "react";
import { ResultMessage } from "@/components/ui/StateMessage";
import { buttonClass, fieldClass, hintClass, labelClass, secondaryButtonClass } from "@/components/ui/styles";
import { Select } from "@/components/ui/Select";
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
  // The page shows the "list" form and any "edit" form at once, so every ID
  // must be unique.
  const id = useId();
  const problem = describeToolProblem(values.name, values.description);
  const touched = values.name !== "" || values.description !== "";
  const showProblem = touched && problem !== null;
  const problemId = showProblem ? ` ${id}-problem` : "";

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
      <div className="grid gap-1">
        <label className={labelClass}>
          Name
          <input
            required
            maxLength={TOOL_NAME_MAX}
            value={values.name}
            onChange={(e) => set("name", e.target.value)}
            aria-invalid={showProblem}
            aria-describedby={`${id}-name-hint${problemId}`}
            className={fieldClass}
          />
        </label>
        <p id={`${id}-name-hint`} className={hintClass}>
          A short name neighbors will recognize, like &ldquo;Cordless drill&rdquo; or &ldquo;Camping tent for 4&rdquo;.
        </p>
      </div>
      <div className="flex flex-wrap gap-4">
        <label className={labelClass}>
          Category
          <Select value={values.category} onChange={(e) => set("category", e.target.value as ToolCategory)}>
            {(Object.keys(CATEGORY_LABELS) as ToolCategory[]).map((key) => (
              <option key={key} value={key}>
                {CATEGORY_LABELS[key]}
              </option>
            ))}
          </Select>
        </label>
        <label className={labelClass}>
          Condition
          <Select value={values.condition} onChange={(e) => set("condition", e.target.value as ToolCondition)}>
            {(Object.keys(CONDITION_LABELS) as ToolCondition[]).map((key) => (
              <option key={key} value={key}>
                {CONDITION_LABELS[key]}
              </option>
            ))}
          </Select>
        </label>
      </div>
      <div className="grid gap-1">
        <label className={labelClass}>
          Description (optional)
          <textarea
            rows={3}
            value={values.description}
            onChange={(e) => set("description", e.target.value)}
            aria-describedby={`${id}-description-hint${problemId}`}
            className={fieldClass}
          />
        </label>
        <p id={`${id}-description-hint`} className={`flex justify-between gap-4 ${hintClass}`}>
          <span>What comes with it, and anything to know before borrowing it.</span>
          <span>
            {values.description.length} / {TOOL_DESCRIPTION_MAX}
          </span>
        </p>
      </div>
      {/* Always mounted, so screen readers announce the text when it changes. */}
      <div aria-live="polite" className="min-h-5 text-sm text-red-700">
        {showProblem && <p id={`${id}-problem`}>{problem}</p>}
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
      {error && <ResultMessage ok={false}>{error}</ResultMessage>}
      {done && !error && <ResultMessage ok>Saved.</ResultMessage>}
    </form>
  );
}
