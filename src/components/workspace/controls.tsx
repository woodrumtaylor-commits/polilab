"use client";

import { useId, type ReactNode } from "react";
import { cn } from "@/components/ui";

/** Small either/or control built on real radio buttons, so arrow keys and screen readers work. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
}: {
  label: string;
  value: T;
  options: { id: T; label: string; disabled?: boolean; title?: string }[];
  onChange: (value: T) => void;
  className?: string;
}) {
  const name = useId();
  return (
    <fieldset className={cn("inline-flex max-w-full flex-wrap rounded-lg bg-slate-100 p-0.5", className)}>
      <legend className="sr-only">{label}</legend>
      {options.map((option) => (
        <label
          key={option.id}
          title={option.title}
          className={cn(
            "relative cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium has-focus-visible:outline-2 has-focus-visible:outline-brand-500",
            value === option.id ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900",
            option.disabled && "cursor-not-allowed text-slate-400 hover:text-slate-400",
          )}
        >
          <input
            type="radio"
            name={name}
            className="sr-only"
            checked={value === option.id}
            disabled={option.disabled}
            onChange={() => onChange(option.id)}
          />
          {option.label}
        </label>
      ))}
    </fieldset>
  );
}

export function Switch({ checked, onChange, children }: { checked: boolean; onChange: (checked: boolean) => void; children: ReactNode }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="inline-flex items-center gap-2 rounded text-sm font-medium text-slate-800">
      <span aria-hidden="true" className={cn("relative h-5 w-9 shrink-0 rounded-full transition-colors", checked ? "bg-brand-600" : "bg-slate-300")}>
        <span className={cn("absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform", checked && "translate-x-4")} />
      </span>
      {children}
    </button>
  );
}
