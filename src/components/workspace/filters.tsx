"use client";

import { useState } from "react";
import { Filter as FilterIcon, Plus, X } from "lucide-react";
import type { Dataset } from "@/lib/data/dataset";
import { rowUnit, type RowUnit } from "@/lib/data/unit";
import type { VariableMeta } from "@/lib/data/types";
import type { Filter } from "@/lib/stats/types";
import { Button, Input, Label, Modal } from "@/components/ui";
import { VariablePicker } from "./variable-picker";

/** "Age: 18 to 30", "Party identification: Democrat or Republican". */
export function describeFilter(filter: Filter, dataset: Dataset): string {
  const variable = dataset.hasVariable(filter.variable) ? dataset.variable(filter.variable) : null;
  const parts: string[] = [];
  if (filter.in) {
    const labels = filter.in.map((code) => variable?.values?.find((value) => value.code === code)?.label ?? String(code));
    parts.push(labels.length > 3 ? `${labels.length} categories` : labels.join(" or ") || "nothing selected");
  }
  if (filter.min !== undefined && filter.max !== undefined) parts.push(`${filter.min} to ${filter.max}`);
  else if (filter.min !== undefined) parts.push(`${filter.min} or more`);
  else if (filter.max !== undefined) parts.push(`${filter.max} or less`);
  return `${variable?.label ?? filter.variable}: ${parts.join(", ")}`;
}

type Editing = { step: "pick" } | { step: "edit"; index: number; variable: string } | null;

export function Filters({ dataset, filters, onChange }: { dataset: Dataset; filters: Filter[]; onChange: (filters: Filter[]) => void }) {
  const [editing, setEditing] = useState<Editing>(null);
  const close = () => setEditing(null);
  const edited = editing?.step === "edit" ? editing : null;
  const unit = rowUnit(dataset.meta);
  const included = unit.survey
    ? { title: "Who is included", all: "everyone who answered", some: "only people who match" }
    : { title: `Which ${unit.many} are included`, all: "all of them", some: "only those that match" };

  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-labelledby="filters-label">
      <p id="filters-label" className="w-full text-sm font-medium text-slate-800">
        {included.title}{" "}
        <span className="ml-0.5 font-normal text-slate-600">{filters.length === 0 ? included.all : included.some}</span>
      </p>
      {filters.map((filter, index) => {
        const text = describeFilter(filter, dataset);
        return (
          <span key={`${filter.variable}-${index}`} className="inline-flex max-w-full items-center rounded-full border border-brand-200 bg-brand-50 text-xs font-medium text-brand-900">
            <button
              type="button"
              onClick={() => setEditing({ step: "edit", index, variable: filter.variable })}
              className="flex min-w-0 items-center gap-1.5 rounded-l-full py-1 pl-2.5 pr-1 text-left"
              aria-label={`Change filter: ${text}`}
            >
              <FilterIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span className="min-w-0">{text}</span>
            </button>
            <button type="button" aria-label={`Remove filter: ${text}`} onClick={() => onChange(filters.filter((_, i) => i !== index))} className="rounded-full p-1.5 hover:bg-brand-100">
              <X className="h-3 w-3" />
            </button>
          </span>
        );
      })}
      <Button variant="secondary" size="sm" onClick={() => setEditing({ step: "pick" })}>
        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
        {filters.length ? "Add another filter" : "Add a filter"}
      </Button>

      <VariablePicker
        open={editing?.step === "pick"}
        title="Filter: choose a variable"
        hint={unit.survey ? "A filter keeps only some respondents, for example only voters or only people under 30." : `A filter keeps only some ${unit.many}, for example only those in one region.`}
        dataset={dataset}
        fit={() => ({ ok: true })}
        noteFor={(variable) => (filters.some((filter) => filter.variable === variable.name) ? "Already filtered: choosing it edits that filter" : undefined)}
        onPick={(name) => {
          const index = filters.findIndex((filter) => filter.variable === name);
          setEditing({ step: "edit", index, variable: name });
        }}
        onClose={() => setEditing((current) => (current?.step === "pick" ? null : current))}
      />
      <Modal open={edited !== null} onClose={close} title={edited ? `Filter: ${dataset.variable(edited.variable).label}` : "Filter"}>
        {edited ? (
          <FilterForm
            variable={dataset.variable(edited.variable)}
            unit={unit}
            initial={filters[edited.index]}
            onCancel={close}
            onSave={(filter) => {
              onChange(edited.index >= 0 ? filters.map((existing, i) => (i === edited.index ? filter : existing)) : [...filters, filter]);
              close();
            }}
          />
        ) : null}
      </Modal>
    </div>
  );
}

function FilterForm({ variable, unit, initial, onSave, onCancel }: { variable: VariableMeta; unit: RowUnit; initial?: Filter; onSave: (filter: Filter) => void; onCancel: () => void }) {
  const values = variable.values ?? [];
  const byCategory = values.length > 0;
  const [codes, setCodes] = useState<number[]>(() => {
    if (!initial) return [];
    if (initial.in) return initial.in;
    return values.map((value) => value.code).filter((code) => code >= (initial.min ?? -Infinity) && code <= (initial.max ?? Infinity));
  });
  const [min, setMin] = useState(initial?.min?.toString() ?? "");
  const [max, setMax] = useState(initial?.max?.toString() ?? "");

  const low = min.trim() === "" ? undefined : Number(min);
  const high = max.trim() === "" ? undefined : Number(max);
  let problem = "";
  if (byCategory) {
    if (codes.length === 0) problem = "Tick at least one category.";
    else if (codes.length === values.length) problem = unit.survey ? "Every category is ticked, so this filter would keep everyone who answered." : `Every category is ticked, so this filter would keep all the ${unit.many}.`;
  } else if (low === undefined && high === undefined) problem = "Enter a lowest value, a highest value, or both.";
  else if (Number.isNaN(low) || Number.isNaN(high)) problem = "Enter numbers only.";
  else if (low !== undefined && high !== undefined && low > high) problem = "The lowest value is above the highest value.";
  const blocked = problem !== "" && !(byCategory && codes.length === values.length);

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (blocked) return;
        if (byCategory) onSave({ variable: variable.name, in: [...codes].sort((a, b) => a - b) });
        else onSave({ variable: variable.name, ...(low !== undefined ? { min: low } : {}), ...(high !== undefined ? { max: high } : {}) });
      }}
    >
      {byCategory ? (
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-slate-700">{unit.survey ? "Keep only respondents who answered:" : `Keep only ${unit.many} in these categories:`}</legend>
          <div className="max-h-[45vh] space-y-0.5 overflow-y-auto pl-0.5">
            {values.map((value) => (
              <label key={value.code} className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm hover:bg-slate-50">
                <input
                  type="checkbox"
                  className="h-4 w-4 shrink-0 accent-brand-600"
                  checked={codes.includes(value.code)}
                  onChange={(event) => setCodes(event.target.checked ? [...codes, value.code] : codes.filter((code) => code !== value.code))}
                />
                {value.label}
              </label>
            ))}
          </div>
        </fieldset>
      ) : (
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-slate-700">
            Keep only {unit.many} between
            {variable.min !== undefined && variable.max !== undefined ? ` (the data run from ${variable.min} to ${variable.max}${variable.unit ? ` ${variable.unit}` : ""})` : ""}:
          </legend>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="filter-min">Lowest value</Label>
              <Input id="filter-min" inputMode="decimal" autoComplete="off" placeholder={variable.min?.toString() ?? "No minimum"} value={min} onChange={(event) => setMin(event.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="filter-max">Highest value</Label>
              <Input id="filter-max" inputMode="decimal" autoComplete="off" placeholder={variable.max?.toString() ?? "No maximum"} value={max} onChange={(event) => setMax(event.target.value)} />
            </div>
          </div>
          <p className="mt-2 text-xs text-slate-500">Both ends are included. Leave one empty for “or more” / “or less”.</p>
        </fieldset>
      )}
      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-4">
        <p className="mr-auto text-xs text-slate-600" aria-live="polite">
          {problem}
        </p>
        <Button variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" size="sm" disabled={blocked}>
          {initial ? "Save filter" : "Add filter"}
        </Button>
      </div>
    </form>
  );
}
