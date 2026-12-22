import type { AnalysisSpec } from "../../src/lib/stats/types";

/** Analyses checked against R, each run weighted and unweighted. `id` names the stored reference. */
type Body<S> = S extends AnalysisSpec ? Omit<S, "dataset" | "weighted"> : never;
const bodies: Record<string, Body<AnalysisSpec>> = {
  "describe-nominal": { kind: "describe", variable: "party" },
  "describe-ordinal": { kind: "describe", variable: "ideo5" },
  "describe-interval": { kind: "describe", variable: "age" },
  "describe-interval-few-values": { kind: "describe", variable: "guns_index" },
  "describe-post-continuous": { kind: "describe", variable: "therm" },
  "describe-post-binary": { kind: "describe", variable: "turnout" },
  "describe-filtered": {
    kind: "describe", variable: "therm", filters: [{ variable: "party", in: [2, 3] }, { variable: "age", min: 30, max: 64 }],
  },
  "describe-empty-category": { kind: "describe", variable: "ideo5", filters: [{ variable: "ideo5", min: 2, max: 4 }] },
  "describe-pre-variable-post-filter": { kind: "describe", variable: "approve", filters: [{ variable: "turnout", in: [1] }] },

  "crosstab-basic": { kind: "crosstab", row: "approve", col: "party" },
  "crosstab-2x2": { kind: "crosstab", row: "turnout", col: "gender" },
  "crosstab-null": { kind: "crosstab", row: "gender", col: "region" },
  "crosstab-post": { kind: "crosstab", row: "vote_rep", col: "ideo5" },
  "crosstab-control": { kind: "crosstab", row: "vote_rep", col: "party", control: "gender" },
  "crosstab-control-sparse": { kind: "crosstab", row: "approve", col: "region", control: "ideo5" },
  "crosstab-filtered": {
    kind: "crosstab", row: "approve", col: "educ", filters: [{ variable: "party", in: [1] }, { variable: "age", max: 40 }],
  },
  "crosstab-empty-column": { kind: "crosstab", row: "approve", col: "party", filters: [{ variable: "party", in: [1, 3] }] },
  "crosstab-interval-row": { kind: "crosstab", row: "guns_index", col: "party" },
  "crosstab-post-filter": { kind: "crosstab", row: "approve", col: "party", filters: [{ variable: "therm", min: 25 }] },

  "means-two-groups": { kind: "means", outcome: "age", group: "gender" },
  "means-two-groups-post": { kind: "means", outcome: "therm", group: "vote_rep" },
  "means-three-groups": { kind: "means", outcome: "guns_index", group: "party" },
  "means-ordinal-outcome": { kind: "means", outcome: "approve", group: "educ" },
  "means-proportion": { kind: "means", outcome: "turnout", group: "educ" },
  "means-control": { kind: "means", outcome: "therm", group: "party", control: "gender" },
  "means-control-two-groups": { kind: "means", outcome: "age", group: "gender", control: "party" },
  "means-filtered-to-two-groups": {
    kind: "means", outcome: "therm", group: "party", filters: [{ variable: "party", in: [1, 2] }, { variable: "region", in: [3] }],
  },
  "means-interval-groups": { kind: "means", outcome: "therm", group: "guns_index" },
  "means-null": { kind: "means", outcome: "age", group: "region" },

  "correlation-post": { kind: "correlation", x: "age", y: "therm" },
  "correlation-ordinal": { kind: "correlation", x: "ideo5", y: "therm" },
  "correlation-pre": { kind: "correlation", x: "age", y: "guns_index" },
  "correlation-binary": { kind: "correlation", x: "therm", y: "vote_rep" },
  "correlation-filtered": { kind: "correlation", x: "ideo5", y: "guns_index", filters: [{ variable: "party", in: [3] }, { variable: "turnout", in: [0] }] },

  "ols-simple": { kind: "regression", model: "ols", outcome: "guns_index", predictors: [{ variable: "age", as: "numeric" }] },
  "ols-mixed": {
    kind: "regression", model: "ols", outcome: "therm",
    predictors: [
      { variable: "age", as: "numeric" },
      { variable: "party", as: "categorical", reference: 3 },
      { variable: "gender", as: "categorical" },
      { variable: "ideo5", as: "numeric" },
    ],
  },
  "ols-ordinal-outcome": {
    kind: "regression", model: "ols", outcome: "approve",
    predictors: [{ variable: "ideo5", as: "categorical", reference: 3 }, { variable: "educ", as: "categorical" }],
  },
  "ols-linear-probability": {
    kind: "regression", model: "ols", outcome: "turnout",
    predictors: [{ variable: "educ", as: "numeric" }, { variable: "region", as: "categorical", reference: 4 }],
  },
  "ols-filtered": {
    kind: "regression", model: "ols", outcome: "guns_index",
    predictors: [{ variable: "party", as: "categorical", reference: 2 }, { variable: "age", as: "numeric" }],
    filters: [{ variable: "party", in: [2, 3] }, { variable: "turnout", in: [1] }],
  },

  "logit-simple": { kind: "regression", model: "logit", outcome: "turnout", predictors: [{ variable: "age", as: "numeric" }] },
  "logit-mixed": {
    kind: "regression", model: "logit", outcome: "vote_rep",
    predictors: [
      { variable: "party", as: "categorical", reference: 3 },
      { variable: "ideo5", as: "numeric" },
      { variable: "age", as: "numeric" },
      { variable: "gender", as: "categorical", reference: 2 },
    ],
  },
  "logit-event": {
    kind: "regression", model: "logit", outcome: "approve", event: [3, 4],
    predictors: [{ variable: "educ", as: "categorical" }, { variable: "guns_index", as: "numeric" }, { variable: "region", as: "categorical" }],
  },
  "logit-event-single": {
    kind: "regression", model: "logit", outcome: "party", event: [2],
    predictors: [{ variable: "ideo5", as: "categorical", reference: 3 }, { variable: "age", as: "numeric" }],
  },
  "logit-event-zero": {
    kind: "regression", model: "logit", outcome: "turnout", event: [0],
    predictors: [{ variable: "educ", as: "categorical", reference: 4 }],
  },
  "logit-filtered": {
    kind: "regression", model: "logit", outcome: "vote_rep",
    predictors: [{ variable: "therm", as: "numeric" }, { variable: "gender", as: "categorical" }],
    filters: [{ variable: "region", in: [1, 2, 4] }, { variable: "age", min: 25 }],
  },
};

export const parityCases: { id: string; spec: AnalysisSpec }[] = Object.entries(bodies).flatMap(([id, body]) =>
  [false, true].map((weighted) => ({
    id: `${id}-${weighted ? "weighted" : "unweighted"}`,
    spec: { dataset: "mini", weighted, ...body } as AnalysisSpec,
  })),
);
