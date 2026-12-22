import type { Dataset } from "@/lib/data/dataset";
import type { AnalysisSpec } from "@/lib/stats/types";

export interface RCodeOptions {
  /** File the student downloaded. Defaults to "<dataset id>.csv.gz". */
  csvFileName?: string;
}

/** Where the app serves a dataset's CSV for R users. */
export function datasetCsvPath(datasetId: string): string {
  return `/datasets/${datasetId}/${datasetId}.csv.gz`;
}

/**
 * A complete, commented R script that reproduces an analysis on the downloaded CSV.
 * Placeholder implementation.
 */
export function generateRCode(spec: AnalysisSpec, dataset: Dataset, options: RCodeOptions = {}): string {
  const file = options.csvFileName ?? `${dataset.id}.csv.gz`;
  return `# R code for this analysis is not available yet.\nd <- read.csv("${file}")\n`;
}
