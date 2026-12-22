import type { Dataset } from "@/lib/data/dataset";
import type { AnalysisKind, AnalysisSpec } from "./types";

export const ANALYSIS_KINDS: { kind: AnalysisKind; label: string; blurb: string }[] = [
  { kind: "describe", label: "Describe", blurb: "One variable: frequencies or summary statistics" },
  { kind: "crosstab", label: "Crosstab", blurb: "Compare percentages across groups" },
  { kind: "means", label: "Compare means", blurb: "Average of a scale within each group" },
  { kind: "correlation", label: "Correlation", blurb: "Scatterplot and strength of a linear relationship" },
  { kind: "regression", label: "Regression", blurb: "Several predictors of one outcome" },
];

/** Names of every variable an analysis uses, including filters (decides the weight and the complete cases). */
export function variablesInSpec(spec: AnalysisSpec): string[] {
  const names: string[] = [];
  switch (spec.kind) {
    case "describe":
      names.push(spec.variable);
      break;
    case "crosstab":
      names.push(spec.row, spec.col);
      if (spec.control) names.push(spec.control);
      break;
    case "means":
      names.push(spec.outcome, spec.group);
      if (spec.control) names.push(spec.control);
      break;
    case "correlation":
      names.push(spec.x, spec.y);
      break;
    case "regression":
      names.push(spec.outcome, ...spec.predictors.map((predictor) => predictor.variable));
      break;
  }
  for (const filter of spec.filters ?? []) names.push(filter.variable);
  return [...new Set(names)];
}

/** One-line description of an analysis, e.g. "Crosstab: abortion by pid3 (weighted)". */
export function summarizeSpec(spec: AnalysisSpec, dataset?: Dataset): string {
  const name = (variable: string) =>
    dataset && dataset.hasVariable(variable) ? dataset.variable(variable).label : variable;
  let text: string;
  switch (spec.kind) {
    case "describe":
      text = `Describe: ${name(spec.variable)}`;
      break;
    case "crosstab":
      text = `Crosstab: ${name(spec.row)} by ${name(spec.col)}`;
      if (spec.control) text += `, controlling for ${name(spec.control)}`;
      break;
    case "means":
      text = `Compare means: ${name(spec.outcome)} by ${name(spec.group)}`;
      if (spec.control) text += `, controlling for ${name(spec.control)}`;
      break;
    case "correlation":
      text = `Correlation: ${name(spec.x)} and ${name(spec.y)}`;
      break;
    case "regression":
      text = `${spec.model === "logit" ? "Logistic regression" : "Regression"}: ${name(spec.outcome)} on ${
        spec.predictors.map((predictor) => name(predictor.variable)).join(", ") || "(no predictors)"
      }`;
      break;
  }
  const filterCount = spec.filters?.length ?? 0;
  if (filterCount > 0) text += ` [${filterCount} filter${filterCount > 1 ? "s" : ""}]`;
  text += spec.weighted ? " (weighted)" : " (unweighted)";
  return text;
}

/** Order-insensitive structural equality of two specs. */
export function specsEqual(a: AnalysisSpec, b: AnalysisSpec): boolean {
  return JSON.stringify(normalizeSpec(a)) === JSON.stringify(normalizeSpec(b));
}

function normalizeSpec(spec: AnalysisSpec): unknown {
  const filters = [...(spec.filters ?? [])]
    .map((filter) => ({
      variable: filter.variable,
      in: filter.in ? [...filter.in].sort((x, y) => x - y) : null,
      min: filter.min ?? null,
      max: filter.max ?? null,
    }))
    .sort((x, y) => x.variable.localeCompare(y.variable));
  const base = { dataset: spec.dataset, weighted: spec.weighted, filters };
  switch (spec.kind) {
    case "describe":
      return { ...base, kind: spec.kind, variable: spec.variable };
    case "crosstab":
      return { ...base, kind: spec.kind, row: spec.row, col: spec.col, control: spec.control ?? null };
    case "means":
      return { ...base, kind: spec.kind, outcome: spec.outcome, group: spec.group, control: spec.control ?? null };
    case "correlation":
      return { ...base, kind: spec.kind, x: spec.x, y: spec.y };
    case "regression":
      return {
        ...base,
        kind: spec.kind,
        model: spec.model,
        outcome: spec.outcome,
        event: spec.event ? [...spec.event].sort((x, y) => x - y) : null,
        predictors: [...spec.predictors]
          .map((predictor) => ({
            variable: predictor.variable,
            as: predictor.as,
            reference: predictor.reference ?? null,
          }))
          .sort((x, y) => x.variable.localeCompare(y.variable)),
      };
  }
}
