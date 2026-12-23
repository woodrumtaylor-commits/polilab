/** The analyses whose full readings are stored in __golden__ (see golden.test.ts). */
import type { AnalysisSpec } from "@/lib/stats/types";

const w = { dataset: "mini", weighted: true } as const;
const u = { dataset: "mini", weighted: false } as const;

export const GOLDEN_CASES: Record<string, AnalysisSpec> = {
  "describe-nominal-weighted": { ...w, kind: "describe", variable: "party" },
  "describe-nominal-close-call": { ...u, kind: "describe", variable: "gender" },
  "describe-ordinal-weighted": { ...w, kind: "describe", variable: "ideo5" },
  "describe-interval-age": { ...w, kind: "describe", variable: "age" },
  "describe-index-unweighted": { ...u, kind: "describe", variable: "guns_index" },
  "crosstab-party-weighted": { ...w, kind: "crosstab", row: "approve", col: "party" },
  "crosstab-ordered-trend": { ...w, kind: "crosstab", row: "vote_rep", col: "ideo5" },
  "crosstab-turnout-by-education": { ...w, kind: "crosstab", row: "turnout", col: "educ" },
  "crosstab-not-significant": { ...u, kind: "crosstab", row: "approve", col: "region" },
  "crosstab-control-holds": { ...w, kind: "crosstab", row: "vote_rep", col: "party", control: "gender" },
  "crosstab-control-too-small": { ...w, kind: "crosstab", row: "vote_rep", col: "party", control: "ideo5" },
  "crosstab-filtered": { ...w, kind: "crosstab", row: "turnout", col: "gender", filters: [{ variable: "age", max: 39 }] },
  "crosstab-swapped": { ...u, kind: "crosstab", row: "gender", col: "party" },
  "means-party-thermometer": { ...w, kind: "means", outcome: "therm", group: "party" },
  "means-two-groups": { ...u, kind: "means", outcome: "guns_index", group: "gender" },
  "means-not-significant": { ...w, kind: "means", outcome: "age", group: "region" },
  "means-zero-one-outcome": { ...w, kind: "means", outcome: "turnout", group: "educ" },
  "means-ordinal-outcome": { ...u, kind: "means", outcome: "approve", group: "party" },
  "means-control": { ...w, kind: "means", outcome: "therm", group: "gender", control: "party" },
  "correlation-weighted": { ...w, kind: "correlation", x: "age", y: "therm" },
  "correlation-ordinal": { ...u, kind: "correlation", x: "ideo5", y: "guns_index" },
  "correlation-zero-one": { ...w, kind: "correlation", x: "age", y: "turnout" },
  "ols-single": { ...u, kind: "regression", model: "ols", outcome: "therm", predictors: [{ variable: "age", as: "numeric" }] },
  "ols-multiple": {
    ...w, kind: "regression", model: "ols", outcome: "therm",
    predictors: [{ variable: "party", as: "categorical" }, { variable: "age", as: "numeric" }, { variable: "gender", as: "categorical" }, { variable: "educ", as: "numeric" }],
  },
  "ols-not-significant": { ...u, kind: "regression", model: "ols", outcome: "age", predictors: [{ variable: "region", as: "categorical" }] },
  "logit-turnout": {
    ...w, kind: "regression", model: "logit", outcome: "turnout", event: [1],
    predictors: [{ variable: "age", as: "numeric" }, { variable: "educ", as: "categorical" }, { variable: "gender", as: "categorical" }],
  },
  "logit-vote": {
    ...u, kind: "regression", model: "logit", outcome: "vote_rep",
    predictors: [{ variable: "party", as: "categorical", reference: 3 }, { variable: "age", as: "numeric" }],
  },
};
