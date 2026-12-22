import type { Dataset } from "@/lib/data/dataset";
import type { AnalysisSpec, Filter } from "@/lib/stats/types";
import type { AnalysisRequirement } from "./types";

export interface RequirementOptions {
  /** Also require the "use survey weights" setting to match the instructor's analysis. */
  requireWeights?: boolean;
  /** Also require exactly the same filters as the instructor's analysis. */
  requireFilters?: boolean;
}

/**
 * Turns an analysis an instructor built in the workspace into the answer key for an "analysis" question.
 * The grader (grade.ts) checks only what is listed here: the type of analysis, each variable's role,
 * and for a regression the model and the set of predictors.
 */
export function requirementFromSpec(spec: AnalysisSpec, options: RequirementOptions = {}): AnalysisRequirement {
  const requirement: AnalysisRequirement = { kind: spec.kind, variables: {} };
  switch (spec.kind) {
    case "describe":
      requirement.variables = { variable: spec.variable };
      break;
    case "crosstab":
      requirement.variables = { row: spec.row, col: spec.col, ...(spec.control ? { control: spec.control } : {}) };
      break;
    case "means":
      requirement.variables = { outcome: spec.outcome, group: spec.group, ...(spec.control ? { control: spec.control } : {}) };
      break;
    case "correlation":
      requirement.variables = { x: spec.x, y: spec.y };
      break;
    case "regression":
      requirement.variables = { outcome: spec.outcome };
      requirement.predictors = spec.predictors.map((predictor) => predictor.variable);
      requirement.model = spec.model;
      break;
  }
  if (options.requireWeights) requirement.weighted = spec.weighted;
  if (options.requireFilters) requirement.filters = spec.filters ?? [];
  return requirement;
}

/**
 * One plain-English sentence describing what an answer key expects, for example
 * "A crosstab with Presidential approval (approve) in the rows and Party (party) in the columns."
 * Pass the dataset to get variable and category labels; without it, variable names are used.
 * Plain text, no Markdown.
 */
export function describeRequirement(requirement: AnalysisRequirement, dataset?: Dataset): string {
  const name = (variable: string | undefined): string => {
    if (!variable) return "any variable";
    if (dataset?.hasVariable(variable)) return `${dataset.variable(variable).label} (${variable})`;
    return variable;
  };
  const v = requirement.variables;
  let text: string;
  switch (requirement.kind) {
    case "describe":
      text = `A description of ${name(v.variable)}`;
      break;
    case "crosstab":
      text = `A crosstab with ${name(v.row)} in the rows and ${name(v.col)} in the columns`;
      break;
    case "means":
      text = `A comparison of the mean of ${name(v.outcome)} across the groups of ${name(v.group)}`;
      break;
    case "correlation":
      text = `A correlation between ${name(v.x)} and ${name(v.y)}`;
      break;
    case "regression": {
      const model =
        requirement.model === "logit" ? "A logistic regression" : requirement.model === "ols" ? "A linear regression" : "A regression";
      const predictors = requirement.predictors?.length ? ` on ${joinList(requirement.predictors.map(name))}` : "";
      text = `${model} of ${name(v.outcome)}${predictors}`;
      break;
    }
  }
  if (v.control && (requirement.kind === "crosstab" || requirement.kind === "means")) {
    text += `, controlling for ${name(v.control)}`;
  }
  if (requirement.filters) {
    text +=
      requirement.filters.length > 0
        ? `, limited to ${joinList(requirement.filters.map((filter) => describeFilter(filter, dataset)))}`
        : ", with no filters";
  }
  if (requirement.weighted !== undefined) {
    text += requirement.weighted ? ", using survey weights" : ", without survey weights";
  }
  return `${text}.`;
}

/** "Age: 18 to 29" or "Party: Democrat or Republican". Plain text. */
export function describeFilter(filter: Filter, dataset?: Dataset): string {
  const known = dataset?.hasVariable(filter.variable) ? dataset : undefined;
  const label = known ? known.variable(filter.variable).label : filter.variable;
  if (filter.in && filter.in.length > 0) {
    const labels = filter.in.map((code) => (known ? known.labelFor(filter.variable, code) : String(code)));
    return `${label}: ${joinList(labels, "or")}`;
  }
  if (filter.min !== undefined && filter.max !== undefined) return `${label}: ${filter.min} to ${filter.max}`;
  if (filter.min !== undefined) return `${label}: ${filter.min} or more`;
  if (filter.max !== undefined) return `${label}: ${filter.max} or less`;
  return label;
}

function joinList(items: string[], word = "and"): string {
  if (items.length <= 1) return items.join("");
  if (items.length === 2) return `${items[0]} ${word} ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, ${word} ${items[items.length - 1]}`;
}
