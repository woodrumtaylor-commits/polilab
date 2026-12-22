"use client";

import { useCallback, useEffect, useState } from "react";
import type { Dataset } from "@/lib/data/dataset";
import { loadDataset } from "@/lib/data/load-browser";

export type DatasetState = { status: "loading" } | { status: "ready"; dataset: Dataset } | { status: "error"; message: string };

/** Loads a dataset once (the loader caches it) and lets the reader try again after a failure. */
export function useDataset(datasetId: string): DatasetState & { retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const key = `${datasetId}#${attempt}`;
  const [settled, setSettled] = useState<{ key: string; state: DatasetState } | null>(null);

  useEffect(() => {
    let current = true;
    loadDataset(datasetId).then(
      (dataset) => current && setSettled({ key, state: { status: "ready", dataset } }),
      (error: unknown) =>
        current && setSettled({ key, state: { status: "error", message: error instanceof Error ? error.message : String(error) } }),
    );
    return () => {
      current = false;
    };
  }, [datasetId, key]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const state: DatasetState = settled?.key === key ? settled.state : { status: "loading" };
  return { ...state, retry };
}
