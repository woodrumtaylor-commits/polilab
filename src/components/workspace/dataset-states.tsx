"use client";

import { Button, EmptyState, Spinner } from "@/components/ui";
import { datasetSummary } from "@/lib/data/registry";

export function DatasetLoading({ datasetId, compact }: { datasetId: string; compact?: boolean }) {
  const name = datasetSummary(datasetId)?.shortTitle ?? "the survey";
  return (
    <div className={`flex items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-600 ${compact ? "py-10" : "py-24"}`}>
      <Spinner label={`Loading ${name}`} />
      Loading {name}…
    </div>
  );
}

export function DatasetFailed({ datasetId, message, retry }: { datasetId: string; message: string; retry: () => void }) {
  const name = datasetSummary(datasetId)?.title ?? `the dataset “${datasetId}”`;
  return (
    <div role="alert">
      <EmptyState title="Could not load this dataset" action={<Button onClick={retry}>Try again</Button>}>
        <p>We could not open {name}. Check your internet connection and try again. If it keeps happening, tell your instructor.</p>
        <details className="mt-3 text-xs text-slate-500">
          <summary className="cursor-pointer">Details for your instructor</summary>
          <p className="mt-1 break-words font-mono">{message}</p>
        </details>
      </EmptyState>
    </div>
  );
}
