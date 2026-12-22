import type { Dataset } from "@/lib/data/dataset";
import { AnalysisError } from "./errors";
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
  // The engine implementation replaces this body: one module per analysis kind.
  throw new AnalysisError("NOT_IMPLEMENTED", `The "${spec.kind}" analysis is not available yet.`);
}
