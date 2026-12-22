"use client";

import { useDeferredValue, useMemo } from "react";
import type { Dataset } from "@/lib/data/dataset";
import { isAnalysisError, runAnalysis } from "@/lib/stats";
import type { AnalysisResult, AnalysisSpec } from "@/lib/stats/types";

export type Outcome = { spec: AnalysisSpec; result: AnalysisResult; error: null } | { spec: AnalysisSpec; result: null; error: string } | null;

function run(dataset: Dataset, spec: AnalysisSpec | null): Outcome {
  if (!spec) return null;
  try {
    return { spec, result: runAnalysis<AnalysisSpec>(dataset, spec), error: null };
  } catch (error) {
    if (isAnalysisError(error)) return { spec, result: null, error: error.message };
    console.error(error);
    return { spec, result: null, error: "Something went wrong with this analysis. Try a different variable, or reload the page." };
  }
}

/** Runs the analysis whenever the spec changes; `stale` while a newer spec is still being computed. */
export function useAnalysis(dataset: Dataset, spec: AnalysisSpec | null): { outcome: Outcome; stale: boolean } {
  const deferred = useDeferredValue(spec);
  const outcome = useMemo(() => run(dataset, deferred), [dataset, deferred]);
  return { outcome, stale: deferred !== spec };
}
