import type { CrosstabSpec } from "@/lib/stats/types";

/**
 * The worked example on the landing page. Change the question, dataset or variables here; every number,
 * the reading and the R code are computed from this when the site is built. If the dataset or a variable
 * is missing, the landing page leaves the example out.
 */
export const SHOWCASE: {
  question: string;
  /** The row category whose column percentages are charted. */
  plotCode: number;
  chartTitle: string;
  spec: CrosstabSpec;
} = {
  question: "Did turnout in the 2024 election differ by age?",
  plotCode: 1,
  chartTitle: "Percent of adult citizens who reported voting, by age group",
  spec: { dataset: "cps2024", kind: "crosstab", row: "voted_census", col: "age7", weighted: true },
};
