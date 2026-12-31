"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { dangerButtonClass, buttonClass, secondaryButtonClass } from "@/components/ui/styles";

// The native <dialog> element: `showModal()` traps the focus, closes on Esc
// and gives the focus back to the button that opened it, so there is no focus
// code to write or get wrong. Cancel comes first, so it is the default focus.
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  danger = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog === null) {
      return;
    }
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      // Esc fires `cancel`. The parent owns `open`, so we hand the decision back.
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
      className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-card border border-stone-200 bg-white p-6 shadow-card-hover backdrop:bg-stone-900/40"
    >
      <h2 id={titleId} className="text-lg font-semibold text-stone-900">
        {title}
      </h2>
      <div className="mt-2 text-sm text-stone-700">{children}</div>
      <div className="mt-5 flex justify-end gap-3">
        <button type="button" onClick={onCancel} className={secondaryButtonClass}>
          Cancel
        </button>
        <button type="button" onClick={onConfirm} className={danger ? dangerButtonClass : buttonClass}>
          {confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
