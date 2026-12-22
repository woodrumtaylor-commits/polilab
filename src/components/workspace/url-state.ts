import type { Dataset } from "@/lib/data/dataset";
import { ANALYSIS_KINDS } from "@/lib/stats/spec";
import type { AnalysisKind, Filter, PredictorSpec } from "@/lib/stats/types";
import { emptyDraft, type Draft } from "./draft";

/**
 * The analysis as a query string that a person can read:
 *   ?dataset=mini&a=crosstab&row=approve&col=party&filter=age:18..30&weights=off
 *   ?a=regression&model=logit&outcome=turnout&event=1&predictors=age,party:cat:1
 *
 * Predictors: "age" is entered as a number, "party:cat" as categories, "party:cat:1" with reference code 1.
 * Filters: "party:1,2" keeps those codes, "age:18..30" keeps a range (either end may be empty).
 */

const OWNED_KEYS = [
  "a", "variable", "row", "col", "outcome", "group", "control", "x", "y",
  "model", "event", "predictors", "filter", "weights",
];

function encodeFilter(filter: Filter): string {
  const parts: string[] = [];
  if (filter.in) parts.push(filter.in.join(","));
  if (filter.min !== undefined || filter.max !== undefined) parts.push(`${filter.min ?? ""}..${filter.max ?? ""}`);
  return `${filter.variable}:${parts.join(";")}`;
}

function decodeFilter(text: string): Filter | null {
  const split = text.indexOf(":");
  if (split < 1) return null;
  const filter: Filter = { variable: text.slice(0, split) };
  for (const part of text.slice(split + 1).split(";")) {
    if (part.includes("..")) {
      const [min, max] = part.split("..");
      if (min !== "" && Number.isFinite(Number(min))) filter.min = Number(min);
      if (max !== "" && Number.isFinite(Number(max))) filter.max = Number(max);
    } else {
      filter.in = decodeCodes(part);
    }
  }
  return filter.in || filter.min !== undefined || filter.max !== undefined ? filter : null;
}

function decodeCodes(text: string): number[] {
  return text.split(",").filter((code) => code !== "" && Number.isFinite(Number(code))).map(Number);
}

function encodePredictor(predictor: PredictorSpec): string {
  if (predictor.as === "numeric") return predictor.variable;
  return predictor.reference === undefined ? `${predictor.variable}:cat` : `${predictor.variable}:cat:${predictor.reference}`;
}

function decodePredictor(text: string): PredictorSpec {
  const [variable, as, reference] = text.split(":");
  if (as !== "cat") return { variable, as: "numeric" };
  const code = Number(reference);
  return reference === undefined || !Number.isFinite(code)
    ? { variable, as: "categorical" }
    : { variable, as: "categorical", reference: code };
}

/** Query string for a draft, keeping unrelated parameters (such as ?dataset=) from `current`. */
export function draftToQuery(draft: Draft, current: string): string {
  const params: [string, string][] = [];
  for (const [key, value] of new URLSearchParams(current)) {
    if (!OWNED_KEYS.includes(key)) params.push([key, value]);
  }
  params.push(["a", draft.kind]);
  const add = (key: string, value: string | undefined) => {
    if (value) params.push([key, value]);
  };
  switch (draft.kind) {
    case "describe":
      add("variable", draft.describe.variable);
      break;
    case "crosstab":
      add("row", draft.crosstab.row);
      add("col", draft.crosstab.col);
      add("control", draft.crosstab.control);
      break;
    case "means":
      add("outcome", draft.means.outcome);
      add("group", draft.means.group);
      add("control", draft.means.control);
      break;
    case "correlation":
      add("x", draft.correlation.x);
      add("y", draft.correlation.y);
      break;
    case "regression":
      add("model", draft.regression.model);
      add("outcome", draft.regression.outcome);
      if (draft.regression.event) params.push(["event", draft.regression.event.join(",")]);
      add("predictors", draft.regression.predictors.map(encodePredictor).join(","));
      break;
  }
  for (const filter of draft.filters) params.push(["filter", encodeFilter(filter)]);
  if (!draft.weighted) params.push(["weights", "off"]);
  return `?${params.map(([key, value]) => `${key}=${readableEncode(value)}`).join("&")}`;
}

/** Percent-encodes, but leaves the separators used above readable (they are legal in a query). */
function readableEncode(value: string): string {
  return encodeURIComponent(value).replace(/%2C/g, ",").replace(/%3A/g, ":").replace(/%3B/g, ";");
}

export interface ParsedQuery {
  draft: Draft;
  /** Variable names in the link that this dataset does not have. */
  unknown: string[];
}

/** Reads a draft back from a query string; null when the query does not describe an analysis. */
export function queryToDraft(query: string, dataset: Dataset, base: Draft = emptyDraft()): ParsedQuery | null {
  const params = new URLSearchParams(query);
  const kind = params.get("a");
  if (!ANALYSIS_KINDS.some((entry) => entry.kind === kind)) return null;

  const unknown = new Set<string>();
  const known = (name: string) => {
    if (dataset.hasVariable(name)) return true;
    unknown.add(name);
    return false;
  };
  const variable = (key: string) => {
    const name = params.get(key);
    return name && known(name) ? name : undefined;
  };

  const draft: Draft = {
    ...base,
    kind: kind as AnalysisKind,
    weighted: params.get("weights") !== "off",
    filters: params
      .getAll("filter")
      .map(decodeFilter)
      .filter((filter): filter is Filter => filter !== null && known(filter.variable)),
  };
  switch (draft.kind) {
    case "describe":
      draft.describe = { variable: variable("variable") };
      break;
    case "crosstab":
      draft.crosstab = { row: variable("row"), col: variable("col"), control: variable("control") };
      break;
    case "means":
      draft.means = { outcome: variable("outcome"), group: variable("group"), control: variable("control") };
      break;
    case "correlation":
      draft.correlation = { x: variable("x"), y: variable("y") };
      break;
    case "regression": {
      const event = params.get("event");
      draft.regression = {
        model: params.get("model") === "logit" ? "logit" : "ols",
        outcome: variable("outcome"),
        event: event === null ? undefined : decodeCodes(event),
        predictors: (params.get("predictors") ?? "")
          .split(",")
          .filter(Boolean)
          .map(decodePredictor)
          .filter((predictor) => known(predictor.variable)),
      };
      break;
    }
  }
  return { draft, unknown: [...unknown] };
}
