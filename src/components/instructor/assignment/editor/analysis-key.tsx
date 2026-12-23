"use client";

import { useState } from "react";
import { Table2 } from "lucide-react";
import type { AnalysisRequirement } from "@/lib/assignments/types";
import { describeFilter, describeRequirement, requirementFromSpec } from "@/lib/assignments/requirement";
import { Alert, Button, FieldError } from "@/components/ui";
import { Workspace } from "@/components/workspace";
import type { Dataset } from "@/lib/data/dataset";
import type { AnalysisSpec } from "@/lib/stats/types";
import { FullDialog } from "../full-dialog";
import { requirementVariables, specFromKey, withChecks, type KnownAnalysis } from "./draft";

/**
 * The key of an "analysis" question. The instructor builds the expected analysis in the workspace; two checkboxes
 * decide whether the weights setting and the filters count too.
 */
export function AnalysisKey({
  id,
  datasetId,
  dataset,
  requirement,
  remembered,
  error,
  onChange,
}: {
  id: string;
  datasetId: string;
  /** Null while loading. */
  dataset: Dataset | null;
  requirement: AnalysisRequirement | null;
  /** What we learned about the analysis during this visit. */
  remembered: KnownAnalysis | undefined;
  error?: string;
  onChange: (requirement: AnalysisRequirement, known: KnownAnalysis) => void;
}) {
  const [building, setBuilding] = useState(false);
  const known: KnownAnalysis =
    remembered?.dataset === datasetId ? remembered : { dataset: datasetId, weighted: requirement?.weighted, filters: requirement?.filters };
  const hasWeights = dataset ? dataset.meta.weights.length > 0 : true;
  const checks = { weights: requirement?.weighted !== undefined, filters: requirement?.filters !== undefined };
  const missing = requirement && dataset ? [...new Set(requirementVariables(requirement))].filter((name) => !dataset.hasVariable(name)) : [];

  function use(spec: AnalysisSpec) {
    const filters = spec.filters ?? [];
    onChange(
      requirementFromSpec(spec, {
        requireWeights: checks.weights && hasWeights,
        // A filter in the analysis is almost always part of the question, so it counts unless the instructor says otherwise.
        requireFilters: checks.filters || filters.length > 0,
      }),
      { dataset: datasetId, spec, weighted: spec.weighted, filters },
    );
    setBuilding(false);
  }

  function setChecks(change: Partial<typeof checks>) {
    if (requirement) onChange(withChecks(requirement, known, { ...checks, ...change }), known);
  }

  const reopen = "To check this too, open the expected analysis again and confirm it.";
  return (
    <div className="space-y-3">
      {requirement ? (
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
          <p className="text-xs font-medium text-slate-500">Full marks for</p>
          <p className="mt-0.5 text-sm font-medium text-slate-900">{describeRequirement(requirement, dataset ?? undefined)}</p>
        </div>
      ) : (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white px-4 py-4 text-sm text-slate-600">
          Build the analysis that a correct answer should have. Students get credit when theirs matches it.
        </div>
      )}
      {missing.length > 0 ? (
        <Alert tone="warning" title="This key does not fit the dataset">
          The dataset has no variable called {missing.join(", ")}. No student can get this question right until you build the analysis again.
        </Alert>
      ) : null}
      <Button id={id} variant={requirement ? "secondary" : "primary"} size="sm" onClick={() => setBuilding(true)} aria-describedby={`${id}-error`}>
        <Table2 className="h-4 w-4" aria-hidden="true" />
        {requirement ? "Change the expected analysis" : "Build the expected analysis"}
      </Button>
      <div id={`${id}-error`}>
        <FieldError>{error}</FieldError>
      </div>

      {requirement ? (
        <>
          <fieldset className="space-y-2">
            <legend className="mb-1 text-sm font-medium text-slate-700">Also check</legend>
            <Check
              checked={checks.weights}
              disabled={!checks.weights && (!hasWeights || known.weighted === undefined)}
              onChange={(weights) => setChecks({ weights })}
              label="The survey weights setting"
              help={
                !hasWeights
                  ? "This dataset has no survey weights."
                  : known.weighted === undefined
                    ? reopen
                    : `Students must have weights turned ${known.weighted ? "on" : "off"}, as in your analysis.`
              }
            />
            <Check
              checked={checks.filters}
              disabled={known.filters === undefined}
              onChange={(filters) => setChecks({ filters })}
              label="The filters"
              help={
                known.filters === undefined
                  ? reopen
                  : known.filters.length > 0
                    ? `Students must limit the analysis to exactly the same cases (${known.filters.map((filter) => describeFilter(filter, dataset ?? undefined)).join("; ")}).`
                    : "Your analysis has no filters, so students must not use any either."
              }
            />
          </fieldset>
          <p className="text-xs leading-relaxed text-slate-600">{creditRules(requirement)}</p>
        </>
      ) : null}

      <FullDialog
        open={building}
        onClose={() => setBuilding(false)}
        title="Build the expected analysis"
        description="Set it up the way a correct answer should be, then press “Use as the expected answer” above the results."
      >
        <div className="mx-auto max-w-[100rem]">
          <Workspace
            datasetId={datasetId}
            initialSpec={requirement && dataset && missing.length === 0 ? specFromKey(requirement, known, dataset) : undefined}
            attach={{
              label: "Use as the expected answer",
              onAttach: use,
              prompt: "Is this the analysis students should hand in?",
              done: "This analysis is now the expected answer.",
              changed: "You changed the analysis since you chose it. Press the button again to update the expected answer.",
            }}
          />
        </div>
      </FullDialog>
    </div>
  );
}

function Check({ checked, disabled, onChange, label, help }: { checked: boolean; disabled: boolean; onChange: (on: boolean) => void; label: string; help: string }) {
  return (
    <label className="flex items-start gap-2.5 text-sm">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 h-4 w-4 shrink-0 accent-brand-600"
      />
      <span>
        <span className="font-medium text-slate-800">{label}</span>
        <span className="block text-xs leading-relaxed text-slate-500">{help}</span>
      </span>
    </label>
  );
}

/** The grader's partial-credit rules, for this key only. */
function creditRules(requirement: AnalysisRequirement): string {
  const half: string[] = [];
  if (requirement.kind === "crosstab") half.push("the rows and columns are swapped");
  if (requirement.weighted !== undefined) half.push("the weights setting is wrong");
  const parts = [
    half.length > 0
      ? `Students get half the points if the only mistake is that ${half.join(" or ")}. Any other mistake earns 0.`
      : "Any mistake earns 0: there is no partial credit for this analysis.",
  ];
  if (requirement.kind === "correlation") parts.push("The order of the two variables does not matter.");
  if (requirement.kind === "regression") {
    parts.push("The order of the predictors, and whether each is entered as a number or as categories, is not checked.");
    if (requirement.model === "logit") parts.push("Which answers count as “yes” is not checked either.");
  }
  if (requirement.weighted === undefined) parts.push("The weights setting is not checked.");
  if (requirement.filters === undefined) parts.push("Filters are not checked.");
  return parts.join(" ");
}
