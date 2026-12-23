import type { ReactNode } from "react";
import { cn, FieldError, Label } from "@/components/ui";

/** Attributes that tie a control to its help text and error for screen readers. */
export function describe(id: string, error?: string) {
  return { id, "aria-describedby": `${id}-help ${id}-error`, "aria-invalid": error ? true : undefined } as const;
}

/** Like the shared Field, with help and error linked to the control: spread `describe(id, error)` on it. */
export function LabeledField({
  id,
  label,
  optional,
  help,
  error,
  action,
  className,
  children,
}: {
  id: string;
  label: string;
  optional?: boolean;
  help?: ReactNode;
  error?: string;
  /** Small control at the end of the label line. */
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("min-w-0 space-y-1", className)}>
      <div className="flex min-h-5 items-end justify-between gap-2">
        <Label htmlFor={id}>
          {label}
          {optional ? <span className="font-normal text-slate-500"> (optional)</span> : null}
        </Label>
        {action}
      </div>
      {children}
      <div id={`${id}-error`}>
        <FieldError>{error}</FieldError>
      </div>
      {help ? (
        <div id={`${id}-help`} className="text-xs leading-relaxed text-slate-500">
          {help}
        </div>
      ) : null}
    </div>
  );
}
