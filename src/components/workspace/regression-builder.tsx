"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import type { Dataset } from "@/lib/data/dataset";
import type { VariableMeta } from "@/lib/data/types";
import type { PredictorSpec } from "@/lib/stats/types";
import { Button, Select } from "@/components/ui";
import { Segmented } from "./controls";
import { checkFit, clearSlot, effectiveEvent, isZeroOne, setModel, slotsFor, type Draft } from "./draft";
import { Slot, SlotPicker } from "./slot";

export function RegressionBuilder({ dataset, draft, onChange }: { dataset: Dataset; draft: Draft; onChange: (draft: Draft) => void }) {
  const [adding, setAdding] = useState(false);
  const [outcomeSlot, predictorSlot] = slotsFor(draft);
  const { model, outcome, predictors } = draft.regression;

  const setPredictor = (index: number, predictor: PredictorSpec) =>
    onChange({ ...draft, regression: { ...draft.regression, predictors: predictors.map((p, i) => (i === index ? predictor : p)) } });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <Segmented
          label="Type of regression"
          value={model}
          onChange={(next) => onChange(setModel(draft, next, dataset))}
          options={[
            { id: "ols", label: "Linear (OLS)" },
            { id: "logit", label: "Logistic" },
          ]}
        />
        <p className="text-xs text-slate-600">
          {model === "ols" ? "For an outcome that is a number or an ordered scale." : "For an outcome that either happened or did not, such as voting."}
        </p>
      </div>
      <div className="grid gap-5 @2xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="min-w-0 space-y-3">
          <Slot dataset={dataset} draft={draft} slot={outcomeSlot} onChange={onChange} step={1} />
          {model === "logit" && outcome ? <EventPicker dataset={dataset} draft={draft} onChange={onChange} /> : null}
        </div>
        <div className="min-w-0" role="group" aria-labelledby="predictors-label">
          <p id="predictors-label" className="mb-1.5 leading-tight">
            <span className="text-sm font-semibold text-slate-900">{predictorSlot.title}</span>
            <span className="ml-1.5 text-xs text-slate-500">{predictorSlot.term}</span>
          </p>
          {predictors.length > 0 ? (
            <ul className="mb-2 space-y-2">
              {predictors.map((predictor, index) => (
                <PredictorRow
                  key={predictor.variable}
                  dataset={dataset}
                  predictor={predictor}
                  onChange={(next) => setPredictor(index, next)}
                  onRemove={() => onChange(clearSlot(draft, "predictor", predictor.variable))}
                />
              ))}
            </ul>
          ) : null}
          {predictors.length === 0 ? (
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="flex min-h-[3.625rem] w-full items-center gap-2.5 rounded-lg border border-dashed border-brand-400 bg-brand-50/60 px-3 py-2 text-left hover:bg-brand-50"
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-semibold text-white">2</span>
              <span>
                <span className="block text-sm font-medium text-brand-800">Add a predictor</span>
                <span className="block text-xs leading-snug text-slate-600">{predictorSlot.hint}</span>
              </span>
            </button>
          ) : (
            <Button variant="secondary" size="sm" onClick={() => setAdding(true)}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add another predictor
            </Button>
          )}
          <SlotPicker dataset={dataset} draft={draft} slot={predictorSlot} open={adding} onClose={() => setAdding(false)} onChange={onChange} />
        </div>
      </div>
    </div>
  );
}

/** Logistic regression: which answers count as "it happened". */
function EventPicker({ dataset, draft, onChange }: { dataset: Dataset; draft: Draft; onChange: (draft: Draft) => void }) {
  const variable = dataset.variable(draft.regression.outcome!);
  const values = variable.values ?? [];
  const event = effectiveEvent(draft, dataset);
  const set = (codes: number[]) => {
    const sorted = [...codes].sort((a, b) => a - b);
    onChange({ ...draft, regression: { ...draft.regression, event: sorted } });
  };
  const two = values.length === 2;
  return (
    <fieldset className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
      <legend className="sr-only">Which answers count as yes</legend>
      <p className="text-xs font-medium text-slate-700" aria-hidden="true">
        Predict the chance of:
      </p>
      <div className="mt-1.5 space-y-1">
        {values.map((value) => (
          <label key={value.code} className="flex cursor-pointer items-start gap-2 text-sm text-slate-800">
            <input
              type={two ? "radio" : "checkbox"}
              name="logit-event"
              className="mt-0.5 h-4 w-4 shrink-0 accent-brand-600"
              checked={event.includes(value.code)}
              onChange={(e) => set(two ? [value.code] : e.target.checked ? [...event, value.code] : event.filter((code) => code !== value.code))}
            />
            {value.label}
          </label>
        ))}
      </div>
      {!two ? (
        <p className="mt-2 text-xs text-slate-600">
          {event.length === 0 ? "Tick the answers that count as “yes”. " : event.length === values.length ? "Leave at least one answer unticked. " : ""}
          Every other answer counts as “no”.
        </p>
      ) : null}
    </fieldset>
  );
}

function PredictorRow({ dataset, predictor, onChange, onRemove }: { dataset: Dataset; predictor: PredictorSpec; onChange: (predictor: PredictorSpec) => void; onRemove: () => void }) {
  const variable = dataset.variable(predictor.variable);
  const numeric = checkFit({ id: "", title: "", term: "", role: "", hint: "", need: "number" }, variable);
  const categorical = checkFit({ id: "", title: "", term: "", role: "", hint: "", need: "categories" }, variable);
  const options = categorical.ok ? categoryOptions(dataset, variable) : [];
  const reference = predictor.reference ?? options[0]?.code;

  return (
    <li className="rounded-lg border border-slate-300 bg-white">
      <div className="flex items-start gap-2 px-3 pt-2">
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium leading-snug text-slate-900">{variable.label}</span>
          <span className="block break-all font-mono text-[11px] text-slate-500">{variable.name}</span>
        </span>
        <button type="button" onClick={onRemove} aria-label={`Remove ${variable.label}`} title="Remove" className="-mr-1.5 rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 pb-2.5 pt-1.5">
        <Segmented
          label={`How to enter ${variable.label}`}
          value={predictor.as}
          onChange={(as) => onChange({ variable: variable.name, as })}
          options={[
            { id: "numeric", label: "As a number", disabled: !numeric.ok, title: numeric.ok ? undefined : numeric.message },
            { id: "categorical", label: "As categories", disabled: !categorical.ok, title: categorical.ok ? undefined : categorical.message },
          ]}
        />
        {predictor.as === "categorical" ? (
          <label className="flex min-w-0 items-center gap-2 text-xs text-slate-600">
            <span className="shrink-0">Compare with</span>
            <Select
              className="!h-7 min-w-0 !px-2 !text-xs"
              value={reference}
              onChange={(event) => onChange({ ...predictor, reference: Number(event.target.value) })}
              title="Reference category: every other category is compared with this one"
            >
              {options.map((option) => (
                <option key={option.code} value={option.code}>
                  {option.label}
                </option>
              ))}
            </Select>
          </label>
        ) : (
          <span className="text-xs text-slate-500">
            {isZeroOne(variable) ? `Effect of “${variable.values![1].label}”` : variable.level === "ordinal" ? "Effect of one step up the scale" : `Effect of each extra ${variable.unit ? `unit (${variable.unit})` : "point"}`}
          </span>
        )}
      </div>
    </li>
  );
}

function categoryOptions(dataset: Dataset, variable: VariableMeta): { code: number; label: string }[] {
  if (variable.values) return variable.values;
  const codes = new Set<number>();
  for (const value of dataset.column(variable.name)) if (!Number.isNaN(value)) codes.add(value);
  return [...codes].sort((a, b) => a - b).map((code) => ({ code, label: String(code) }));
}
