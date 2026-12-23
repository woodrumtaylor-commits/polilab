import type { Dataset } from "@/lib/data/dataset";
import type { AnalysisResult } from "@/lib/stats/types";
import { interpretCorrelation } from "./correlation";
import { interpretCrosstab } from "./crosstab";
import { interpretDescribe } from "./describe";
import { interpretMeans } from "./means";
import { describeFilters, makeNames } from "./names";
import { interpretRegression } from "./regression";
import { capitalize, dropRepeats, toMarkdown, toPlain } from "./text";
import type { Interpretation } from "./types";

export type { Interpretation } from "./types";

/**
 * Explains a result in plain English. Deterministic: the same result always reads the same.
 *
 * One module per analysis kind builds the sentences; this function names the filters and turns labels
 * into safe Markdown (details, cautions) or plain text (headline).
 */
export function interpret(result: AnalysisResult, dataset: Dataset): Interpretation {
  const reading = read(result, dataset);
  let headline = capitalize(reading.headline);
  if (result.spec.filters?.length) {
    const names = makeNames(result, dataset, []);
    headline = `Among ${names.unit.many} who match your ${result.spec.filters.length === 1 ? "filter" : "filters"} (${describeFilters(result, dataset, names)}): ${headline}`;
    if (!names.unit.survey) headline = headline.replace(" who match", " that match");
  }
  return {
    headline: toPlain(dropRepeats(headline)),
    details: reading.details.map((text) => toMarkdown(dropRepeats(capitalize(text)))),
    cautions: reading.cautions.map((text) => toMarkdown(dropRepeats(capitalize(text)))),
  };
}

function read(result: AnalysisResult, dataset: Dataset): Interpretation {
  switch (result.kind) {
    case "describe":
      return interpretDescribe(result, dataset);
    case "crosstab":
      return interpretCrosstab(result, dataset);
    case "means":
      return interpretMeans(result, dataset);
    case "correlation":
      return interpretCorrelation(result, dataset);
    case "regression":
      return interpretRegression(result, dataset);
  }
}
