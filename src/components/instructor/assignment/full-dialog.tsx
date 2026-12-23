"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

/** Full-screen dialog with a scrolling body, for the workspace. Dialogs opened inside it close on their own. */
export function FullDialog({
  open,
  onClose,
  title,
  description,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={(event) => {
        // React also reports the closing of dialogs nested in this one.
        if (event.target === ref.current) onClose();
      }}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-slate-50 p-0 text-slate-900 backdrop:bg-slate-900/40"
    >
      {open ? (
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 py-2.5 sm:px-6">
            <div className="min-w-0">
              <h2 className="text-base font-semibold leading-tight">{title}</h2>
              {description ? <p className="text-xs leading-snug text-slate-600">{description}</p> : null}
            </div>
            <button type="button" onClick={onClose} aria-label="Close without using an analysis" className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100">
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-6">{children}</div>
        </div>
      ) : null}
    </dialog>
  );
}
