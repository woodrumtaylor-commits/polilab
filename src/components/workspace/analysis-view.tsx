"use client";

import { useMemo } from "react";
import type { Dataset } from "@/lib/data/dataset";
import { interpret } from "@/lib/interpret";
import { summarizeSpec } from "@/lib/stats/spec";
import type { AnalysisSpec } from "@/lib/stats/types";
import { Alert } from "@/components/ui";
import { DatasetFailed, DatasetLoading } from "./dataset-states";
import { describeFilter } from "./filters";
import { Reading } from "./reading";
import { ResultTables } from "./tables";
import { useAnalysis } from "./use-analysis";
import { useDataset } from "./use-dataset";

/**
 * Read-only view of one analysis: headline and table. Used wherever an attached analysis is shown.
 * `showReading` is false for a student whose assignment hides the plain-English reading: only the table is shown.
 */
export function AnalysisView({ datasetId, spec, showReading = true }: { datasetId: string; spec: AnalysisSpec; showReading?: boolean }) {
  const state = useDataset(datasetId);
  if (state.status === "loading") return <DatasetLoading datasetId={datasetId} compact />;
  if (state.status === "error") return <DatasetFailed datasetId={datasetId} message={state.message} retry={state.retry} />;
  return <LoadedAnalysisView dataset={state.dataset} spec={spec} showReading={showReading} />;
}

/** The same once the dataset is in memory. */
export function LoadedAnalysisView({ dataset, spec, showReading }: { dataset: Dataset; spec: AnalysisSpec; showReading: boolean }) {
  const { outcome } = useAnalysis(dataset, spec);
  const reading = useMemo(() => (showReading && outcome?.result ? interpret(outcome.result, dataset) : null), [showReading, outcome, dataset]);
  if (!outcome) return null;
  return (
    <div className="@container min-w-0 rounded-xl border border-slate-200 bg-white px-4 py-4">
      <p className="mb-2 text-xs text-slate-500">
        {summarizeSpec(outcome.spec, dataset)}
        {outcome.spec.filters?.length ? `. Only: ${outcome.spec.filters.map((filter) => describeFilter(filter, dataset)).join("; ")}` : ""}
      </p>
      {outcome.result ? (
        <div className="space-y-4">
          {reading ? <Reading reading={reading} compact /> : null}
          <ResultTables result={outcome.result} dataset={dataset} />
        </div>
      ) : (
        <Alert tone="warning" title="This analysis could not be run">
          {outcome.error}
        </Alert>
      )}
    </div>
  );
}
