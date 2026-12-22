import type { Dataset } from "@/lib/data/dataset";
import { runCorrelation } from "./correlation";
import { runCrosstab } from "./crosstab";
import { runDescribe } from "./describe";
import { AnalysisError } from "./errors";
import { runMeans } from "./means";
import { runRegression } from "./regression";
import type { AnalysisResult, AnalysisSpec, ResultFor } from "./types";

export * from "./types";
export * from "./errors";
export * from "./spec";

/**
 * Runs one analysis on a dataset. Pure and synchronous: same inputs, same output.
 * Throws AnalysisError for problems the user can fix (bad variable choice, no cases, ...).
 */
export function runAnalysis<S extends AnalysisSpec>(dataset: Dataset, spec: S): ResultFor<S> {
  return dispatch(dataset, spec) as ResultFor<S>;
}

function dispatch(dataset: Dataset, spec: AnalysisSpec): AnalysisResult {
  if (spec.dataset !== dataset.id) {
    throw new AnalysisError("INVALID_SPEC", `This analysis is for dataset "${spec.dataset}", not "${dataset.id}".`);
  }
  switch (spec.kind) {
    case "describe":
      return runDescribe(dataset, spec);
    case "crosstab":
      return runCrosstab(dataset, spec);
    case "means":
      return runMeans(dataset, spec);
    case "correlation":
      return runCorrelation(dataset, spec);
    case "regression":
      return runRegression(dataset, spec);
    default:
      throw new AnalysisError("INVALID_SPEC", "This kind of analysis does not exist.");
  }
}
