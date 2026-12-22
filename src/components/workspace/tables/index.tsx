import type { Dataset } from "@/lib/data/dataset";
import type { AnalysisResult } from "@/lib/stats/types";
import { CorrelationTable } from "./correlation-table";
import { CrosstabTables, type PercentMode } from "./crosstab-table";
import { DescribeTables } from "./describe-table";
import { MeansTables } from "./means-table";
import { RegressionTables } from "./regression-table";

export type { PercentMode };

/** The table(s) for any result. */
export function ResultTables({ result, dataset, percent, showCounts }: { result: AnalysisResult; dataset: Dataset; percent?: PercentMode; showCounts?: boolean }) {
  switch (result.kind) {
    case "describe":
      return <DescribeTables result={result} />;
    case "crosstab":
      return <CrosstabTables result={result} percent={percent} showCounts={showCounts} />;
    case "means":
      return <MeansTables result={result} />;
    case "correlation":
      return <CorrelationTable result={result} />;
    case "regression":
      return <RegressionTables result={result} labelOf={(name) => dataset.variable(name).label} />;
  }
}
