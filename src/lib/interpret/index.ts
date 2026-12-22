import type { Dataset } from "@/lib/data/dataset";
import { summarizeSpec } from "@/lib/stats/spec";
import type { AnalysisResult } from "@/lib/stats/types";

/** A plain-English reading of one result, written for undergraduates. */
export interface Interpretation {
  /** One sentence with the main takeaway. */
  headline: string;
  /** Supporting points, one short paragraph each. Inline Markdown (**bold**, *italic*) is allowed. */
  details: string[];
  /** Caveats the student should keep in mind (small groups, correlation is not causation, ...). */
  cautions: string[];
}

/**
 * Explains a result in plain English. Deterministic: the same result always reads the same.
 * Placeholder implementation; the real one lives in this folder, one module per analysis kind.
 */
export function interpret(result: AnalysisResult, dataset: Dataset): Interpretation {
  return { headline: summarizeSpec(result.spec, dataset), details: [], cautions: [] };
}
