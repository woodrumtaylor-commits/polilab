import type { Dataset } from "@/lib/data/dataset";
import { variablesInSpec, summarizeSpec } from "@/lib/stats/spec";
import type { AnalysisSpec } from "@/lib/stats/types";
import { correlationCode } from "./correlation";
import { crosstabCode } from "./crosstab";
import { describeCode } from "./describe";
import { meansCode } from "./means";
import { regressionCode } from "./regression";
import { oneLine, Script } from "./script";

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
 *
 * Base R only, plus the survey package when the analysis is weighted. Weighted scripts build the design from
 * every respondent with a weight and then take subset(design, ...) for filters and missing values, which is
 * exactly what the engine in lib/stats does. tests/r-parity runs these scripts and compares every number.
 */
export function generateRCode(spec: AnalysisSpec, dataset: Dataset, options: RCodeOptions = {}): string {
  const file = options.csvFileName ?? `${dataset.id}.csv.gz`;
  for (const name of variablesInSpec(spec)) {
    if (!dataset.hasVariable(name)) return `# Choose variables from ${oneLine(dataset.meta.shortTitle)} to see the R code.\n`;
  }
  const weight = spec.weighted ? dataset.weightFor(variablesInSpec(spec)) : null;
  const effectiveSpec = { ...spec, weighted: weight !== null };
  const script = new Script(dataset, effectiveSpec, weight?.meta ?? null);
  script.comment(oneLine(summarizeSpec(effectiveSpec, dataset)));
  script.comment(`Data: ${oneLine(dataset.meta.title)}`);
  script.blank();
  if (weight) script.line("library(survey)  # run install.packages(\"survey\") once if you do not have it");
  script.comment("Read the data (the file must be in R's working directory). Answers are stored as number codes.");
  script.line(`d <- read.csv(${JSON.stringify(file)})`);

  switch (effectiveSpec.kind) {
    case "describe":
      describeCode(script, effectiveSpec);
      break;
    case "crosstab":
      crosstabCode(script, effectiveSpec);
      break;
    case "means":
      meansCode(script, effectiveSpec);
      break;
    case "correlation":
      correlationCode(script, effectiveSpec);
      break;
    case "regression":
      regressionCode(script, effectiveSpec);
      break;
  }
  return script.toString();
}
