"use client";

import { useState, type TextareaHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Markdown, Textarea } from "@/components/ui";
import { describe, LabeledField } from "./field";

/** A Markdown text box with a preview that updates while typing. */
export function MarkdownField({
  id,
  label,
  optional,
  help,
  error,
  value,
  onChange,
  rows = 2,
  ...rest
}: {
  id: string;
  label: string;
  optional?: boolean;
  help?: string;
  error?: string;
  value: string;
  onChange: (value: string) => void;
} & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange" | "id">) {
  const [previewing, setPreviewing] = useState(false);
  const Icon = previewing ? EyeOff : Eye;
  return (
    <LabeledField
      id={id}
      label={label}
      optional={optional}
      help={help}
      error={error}
      action={
        <button
          type="button"
          aria-pressed={previewing}
          aria-label={`Preview: ${label}`}
          onClick={() => setPreviewing(!previewing)}
          className="inline-flex shrink-0 items-center gap-1 rounded text-xs font-medium text-brand-700 hover:text-brand-900"
        >
          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
          {previewing ? "Hide preview" : "Preview"}
        </button>
      }
    >
      <Textarea
        {...describe(id, error)}
        rows={rows}
        maxLength={20_000}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="field-sizing-content max-h-96"
        {...rest}
      />
      {previewing ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2">
          <p className="mb-1 text-xs font-medium text-slate-500">Preview</p>
          {value.trim() ? <Markdown>{value}</Markdown> : <p className="text-sm text-slate-500">Nothing written yet.</p>}
        </div>
      ) : null}
    </LabeledField>
  );
}

export const MARKDOWN_HELP = "Formatting: **bold**, *italic*, `variable_name`, and lines starting with - for a list.";
