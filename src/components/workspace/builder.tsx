"use client";

import { ArrowLeftRight, Info } from "lucide-react";
import type { Dataset } from "@/lib/data/dataset";
import { variablesInSpec } from "@/lib/stats/spec";
import type { AnalysisSpec, SampleInfo } from "@/lib/stats/types";
import { cn } from "@/components/ui";
import { Switch } from "./controls";
import { checkFit, slotsFor, slotValues, swapSlots, type Draft } from "./draft";
import { Filters } from "./filters";
import { RegressionBuilder } from "./regression-builder";
import { Slot } from "./slot";

/** Builder for the current analysis type: its slots, then weights and filters. */
export function Builder({ dataset, draft, spec, sample, onChange }: { dataset: Dataset; draft: Draft; spec: AnalysisSpec | null; sample: SampleInfo | null; onChange: (draft: Draft) => void }) {
  const slots = slotsFor(draft);
  return (
    <div>
      {draft.kind === "regression" ? (
        <RegressionBuilder dataset={dataset} draft={draft} onChange={onChange} />
      ) : (
        <div className="relative">
          <div className={cn("grid gap-4", slots.length === 2 && "@2xl:grid-cols-2", slots.length === 3 && "@2xl:grid-cols-2 @5xl:grid-cols-3", slots.length === 1 && "@2xl:max-w-lg")}>
            {slots.map((slot, i) => (
              <Slot key={`${draft.kind}-${slot.id}`} dataset={dataset} draft={draft} slot={slot} onChange={onChange} step={i + 1} />
            ))}
          </div>
          <SwapButton dataset={dataset} draft={draft} onChange={onChange} />
        </div>
      )}
      <div className="mt-5 grid items-start gap-x-8 gap-y-4 border-t @2xl:grid-cols-2 border-slate-200 pt-4">
        {dataset.hasWeights ? <Weights dataset={dataset} draft={draft} spec={spec} sample={sample} onChange={onChange} /> : null}
        <div className="min-w-0">
          <Filters dataset={dataset} filters={draft.filters} onChange={(filters) => onChange({ ...draft, filters })} />
        </div>
      </div>
    </div>
  );
}

function SwapButton({ dataset, draft, onChange }: { dataset: Dataset; draft: Draft; onChange: (draft: Draft) => void }) {
  const [first, second] = slotsFor(draft);
  if (!second || draft.kind === "describe" || draft.kind === "regression") return null;
  const [a] = slotValues(draft, first.id);
  const [b] = slotValues(draft, second.id);
  if (!a || !b) return null;
  if (!checkFit(second, dataset.variable(a)).ok || !checkFit(first, dataset.variable(b)).ok) return null;
  return (
    <button
      type="button"
      onClick={() => onChange(swapSlots(draft))}
      className="mt-3 inline-flex items-center gap-1.5 rounded text-xs font-medium text-brand-700 hover:text-brand-900"
    >
      <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
      Swap {first.title.toLowerCase()} and {second.title.toLowerCase()}
    </button>
  );
}

function Weights({ dataset, draft, spec, sample, onChange }: { dataset: Dataset; draft: Draft; spec: AnalysisSpec | null; sample: SampleInfo | null; onChange: (draft: Draft) => void }) {
  return (
    <div className="min-w-0 max-w-md">
      <Switch checked={draft.weighted} onChange={(weighted) => onChange({ ...draft, weighted })}>
        Use survey weights
      </Switch>
      <details className="group mt-1.5 text-xs text-slate-600">
        <summary className="flex cursor-pointer list-none items-start gap-1.5 rounded [&::-webkit-details-marker]:hidden">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
          <span>
            {draft.weighted ? weightLine(dataset, spec, sample) : "Off: results describe only the people interviewed, not the public."}{" "}
            <span className="font-medium text-brand-700 underline underline-offset-2">What are weights?</span>
          </span>
        </summary>
        <p className="mt-1.5 pl-5 leading-relaxed">
          Some kinds of people are more likely to answer a survey than others. Weights count each person a little more or a little less, so that the
          sample matches the population. Leave them on unless your assignment says otherwise.
        </p>
      </details>
    </div>
  );
}

/** Names the weight in use and says why it is that one. */
export function weightLine(dataset: Dataset, spec: AnalysisSpec | null, sample: SampleInfo | null): string {
  const label = sample?.weightLabel ?? (spec ? dataset.weightFor(variablesInSpec(spec))?.meta.label : undefined);
  if (!spec || !label) return "On: results describe the public, not just the people interviewed.";
  if (dataset.meta.weights.length < 2) return `Using: ${label}.`;
  const post = variablesInSpec(spec).find((name) => dataset.hasVariable(name) && dataset.variable(name).wave === "post");
  return post
    ? `Using: ${label}, because “${dataset.variable(post).label}” was asked after the election.`
    : `Using: ${label}, because nothing here was asked after the election.`;
}
