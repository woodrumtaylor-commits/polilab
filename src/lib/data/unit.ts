import type { DatasetMeta } from "./types";

/** What one row of a dataset is: a survey respondent, a state, or (when it cannot be told) a case. */
export interface RowUnit {
  one: string;
  many: string;
  /** True when the rows are people who answered a survey. */
  survey: boolean;
}

const US_STATE = /^(alabama|california|new york|texas|wyoming)$/i;

/** Datasets whose rows are named (for example by state) are aggregate files; the others are surveys. */
export function rowUnit(meta: Pick<DatasetMeta, "rowLabels">): RowUnit {
  const labels = meta.rowLabels;
  if (!labels) return { one: "respondent", many: "respondents", survey: true };
  if (labels.some((label) => US_STATE.test(label))) return { one: "state", many: "states", survey: false };
  return { one: "case", many: "cases", survey: false };
}
