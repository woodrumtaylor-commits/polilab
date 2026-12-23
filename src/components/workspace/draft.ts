import type { Dataset } from "@/lib/data/dataset";
import type { VariableMeta } from "@/lib/data/types";
import type { AnalysisKind, AnalysisSpec, Filter, PredictorSpec } from "@/lib/stats/types";

/**
 * An analysis being built: every slot may still be empty, and each analysis type remembers its own
 * slots so switching tabs never loses work. `draftToSpec` turns it into a runnable spec.
 */
export interface Draft {
  kind: AnalysisKind;
  weighted: boolean;
  filters: Filter[];
  describe: { variable?: string };
  crosstab: { row?: string; col?: string; control?: string };
  means: { outcome?: string; group?: string; control?: string };
  correlation: { x?: string; y?: string };
  regression: { model: "ols" | "logit"; outcome?: string; event?: number[]; predictors: PredictorSpec[] };
}

export function emptyDraft(kind: AnalysisKind = "crosstab"): Draft {
  return {
    kind,
    weighted: true,
    filters: [],
    describe: {},
    crosstab: {},
    means: {},
    correlation: {},
    regression: { model: "ols", predictors: [] },
  };
}

export function specToDraft(spec: AnalysisSpec, base: Draft = emptyDraft()): Draft {
  const draft: Draft = { ...base, kind: spec.kind, weighted: spec.weighted, filters: spec.filters ?? [] };
  switch (spec.kind) {
    case "describe":
      draft.describe = { variable: spec.variable };
      break;
    case "crosstab":
      draft.crosstab = { row: spec.row, col: spec.col, control: spec.control };
      break;
    case "means":
      draft.means = { outcome: spec.outcome, group: spec.group, control: spec.control };
      break;
    case "correlation":
      draft.correlation = { x: spec.x, y: spec.y };
      break;
    case "regression":
      draft.regression = { model: spec.model, outcome: spec.outcome, event: spec.event, predictors: spec.predictors };
      break;
  }
  return draft;
}

/** The runnable analysis, or null while a required slot is empty. */
export function draftToSpec(draft: Draft, dataset: Dataset): AnalysisSpec | null {
  const base = {
    dataset: dataset.id,
    weighted: draft.weighted,
    ...(draft.filters.length ? { filters: draft.filters } : {}),
  };
  switch (draft.kind) {
    case "describe": {
      const { variable } = draft.describe;
      return variable ? { kind: "describe", ...base, variable } : null;
    }
    case "crosstab": {
      const { row, col, control } = draft.crosstab;
      return row && col ? { kind: "crosstab", ...base, row, col, ...(control ? { control } : {}) } : null;
    }
    case "means": {
      const { outcome, group, control } = draft.means;
      return outcome && group ? { kind: "means", ...base, outcome, group, ...(control ? { control } : {}) } : null;
    }
    case "correlation": {
      const { x, y } = draft.correlation;
      return x && y ? { kind: "correlation", ...base, x, y } : null;
    }
    case "regression": {
      const { model, outcome, event, predictors } = draft.regression;
      if (!outcome || predictors.length === 0) return null;
      if (model === "logit" && effectiveEvent(draft, dataset).length === 0) return null;
      return {
        kind: "regression",
        ...base,
        model,
        outcome,
        ...(model === "logit" && event ? { event } : {}),
        predictors,
      };
    }
  }
}

/* ------------------------------------------------------- slots and what fits them */

export type SlotNeed = "any" | "categories" | "number" | "binary";

export interface SlotDef {
  /** Unique within the analysis type: "row", "col", "predictor", ... */
  id: string;
  /** Student wording: "Outcome". */
  title: string;
  /** Textbook term: "dependent variable, in the rows". */
  term: string;
  /** Completes "Use as ...". */
  role: string;
  hint: string;
  need: SlotNeed;
  optional?: boolean;
  multiple?: boolean;
}

export function slotsFor(draft: Draft): SlotDef[] {
  switch (draft.kind) {
    case "describe":
      return [
        { id: "variable", title: "Variable", term: "the one to summarize", role: "the variable", hint: "Any variable works.", need: "any" },
      ];
    case "crosstab":
      return [
        { id: "row", title: "Outcome", term: "dependent variable (rows)", role: "outcome (rows)", hint: "What you want to explain, e.g. whether someone voted.", need: "categories" },
        { id: "col", title: "Groups to compare", term: "independent variable (columns)", role: "groups (columns)", hint: "Who you want to compare, e.g. men and women.", need: "categories" },
        { id: "control", title: "Control variable", term: "optional", role: "control variable", hint: "Repeats the table within each category of this variable.", need: "categories", optional: true },
      ];
    case "means":
      return [
        { id: "outcome", title: "Outcome to average", term: "dependent variable", role: "outcome to average", hint: "A number or an ordered scale.", need: "number" },
        { id: "group", title: "Groups to compare", term: "independent variable", role: "groups to compare", hint: "The categories whose averages you compare.", need: "categories" },
        { id: "control", title: "Control variable", term: "optional", role: "control variable", hint: "Repeats the comparison within each category of this variable.", need: "categories", optional: true },
      ];
    case "correlation":
      return [
        { id: "y", title: "Outcome", term: "dependent variable (vertical axis, Y)", role: "outcome (Y)", hint: "What you want to explain.", need: "number" },
        { id: "x", title: "Explanation", term: "independent variable (horizontal axis, X)", role: "explanation (X)", hint: "What might go along with it.", need: "number" },
      ];
    case "regression":
      return [
        draft.regression.model === "ols"
          ? { id: "outcome", title: "Outcome", term: "dependent variable", role: "outcome", hint: "A number or an ordered scale.", need: "number" }
          : { id: "outcome", title: "Outcome", term: "dependent variable", role: "outcome", hint: "Something that happened or did not, e.g. voted.", need: "binary" },
        { id: "predictor", title: "Predictors", term: "independent variables", role: "a predictor", hint: "Add one or more explanations.", need: "any", multiple: true },
      ];
  }
}

/** Variables currently in a slot (at most one unless the slot takes several). */
export function slotValues(draft: Draft, slotId: string): string[] {
  let value: string | undefined;
  switch (draft.kind) {
    case "describe":
      value = draft.describe.variable;
      break;
    case "crosstab":
      value = draft.crosstab[slotId as "row"];
      break;
    case "means":
      value = draft.means[slotId as "outcome"];
      break;
    case "correlation":
      value = draft.correlation[slotId as "x"];
      break;
    case "regression":
      if (slotId === "predictor") return draft.regression.predictors.map((predictor) => predictor.variable);
      value = draft.regression.outcome;
      break;
  }
  return value ? [value] : [];
}

/** Which slots a variable already fills, for the "in use" markers in the browser. */
export function slotsUsing(draft: Draft, variable: string): SlotDef[] {
  return slotsFor(draft).filter((slot) => slotValues(draft, slot.id).includes(variable));
}

export interface Fit {
  ok: boolean;
  /** Why it does not fit, or something worth knowing when it does. */
  message?: string;
}

/** The engine groups a numeric variable by value only up to this many distinct values. */
const MAX_INTERVAL_CATEGORIES = 25;

/** Whether a variable makes sense in a slot, with the reason in student language. */
export function checkFit(slot: SlotDef, variable: VariableMeta): Fit {
  const categories = variable.values?.length ?? 0;
  switch (slot.need) {
    case "any":
      return { ok: true };
    case "categories":
      if (variable.level !== "interval") return { ok: true };
      if (numericRange(variable) < MAX_INTERVAL_CATEGORIES) return { ok: true, message: "Each number becomes its own category" };
      return { ok: false, message: "A number with many values, not a set of categories. Try Compare means or Correlation." };
    case "number":
      if (variable.level === "interval") return { ok: true };
      if (variable.level === "ordinal") return { ok: true, message: "Ordered categories, treated as a 1-2-3 scale" };
      if (isZeroOne(variable)) return { ok: true, message: `The average is the share who answered “${variable.values![1].label}”` };
      return { ok: false, message: "Its categories have no order, so they cannot be averaged." };
    case "binary":
      if (variable.level === "interval") {
        return { ok: false, message: "A number, not a yes-or-no outcome. Use a linear regression instead." };
      }
      return { ok: true, message: categories > 2 ? "You will choose which categories count as “yes”" : undefined };
  }
}

function numericRange(variable: VariableMeta): number {
  const whole = variable.storage === "u8";
  if (!whole || variable.min === undefined || variable.max === undefined) return Infinity;
  return variable.max - variable.min;
}

export function isZeroOne(variable: VariableMeta): boolean {
  const codes = variable.values?.map((value) => value.code) ?? [];
  return codes.length === 2 && codes[0] === 0 && codes[1] === 1;
}

/** The outcome codes a logistic regression counts as "yes" right now. */
export function effectiveEvent(draft: Draft, dataset: Dataset): number[] {
  const { event, outcome } = draft.regression;
  if (event) return event;
  return outcome && isZeroOne(dataset.variable(outcome)) ? [1] : [];
}

export function defaultPredictor(variable: VariableMeta): PredictorSpec {
  if (variable.level === "nominal" && !isZeroOne(variable)) {
    // No explicit reference: the engine then uses the lowest category present in the analysis.
    return { variable: variable.name, as: "categorical" };
  }
  return { variable: variable.name, as: "numeric" };
}

/* ---------------------------------------------------------------- editing */

/** Puts a variable in a slot. A variable can only play one role, so it leaves any other slot it was in. */
export function assign(draft: Draft, slotId: string, name: string, dataset: Dataset): Draft {
  const replaced = slotValues(draft, slotId)[0];
  if (replaced === name && slotId !== "predictor") return draft;
  let next = draft;
  for (const slot of slotsUsing(draft, name)) {
    if (slot.id !== slotId) next = clearSlot(next, slot.id, name);
  }
  switch (next.kind) {
    case "describe":
      return { ...next, describe: { variable: name } };
    case "crosstab":
      return { ...next, crosstab: { ...next.crosstab, [slotId]: name } };
    case "means":
      return { ...next, means: { ...next.means, [slotId]: name } };
    case "correlation":
      return { ...next, correlation: { ...next.correlation, [slotId]: name } };
    case "regression": {
      const { regression } = next;
      if (slotId === "predictor") {
        if (regression.predictors.some((predictor) => predictor.variable === name)) return next;
        const predictors = [...regression.predictors, defaultPredictor(dataset.variable(name))];
        return { ...next, regression: { ...regression, predictors } };
      }
      return { ...next, regression: { ...regression, outcome: name, event: defaultEvent(regression.model, dataset.variable(name)) } };
    }
  }
}

function defaultEvent(model: "ols" | "logit", variable: VariableMeta): number[] | undefined {
  if (model !== "logit" || isZeroOne(variable)) return undefined;
  const codes = variable.values?.map((value) => value.code) ?? [];
  return codes.length === 2 ? [codes[1]] : undefined;
}

export function clearSlot(draft: Draft, slotId: string, name?: string): Draft {
  switch (draft.kind) {
    case "describe":
      return { ...draft, describe: {} };
    case "crosstab":
      return { ...draft, crosstab: { ...draft.crosstab, [slotId]: undefined } };
    case "means":
      return { ...draft, means: { ...draft.means, [slotId]: undefined } };
    case "correlation":
      return { ...draft, correlation: { ...draft.correlation, [slotId]: undefined } };
    case "regression":
      if (slotId === "predictor") {
        const predictors = draft.regression.predictors.filter((predictor) => predictor.variable !== name);
        return { ...draft, regression: { ...draft.regression, predictors } };
      }
      return { ...draft, regression: { ...draft.regression, outcome: undefined, event: undefined } };
  }
}

/** Exchanges the two main slots, when both variables fit the other side. */
export function swapSlots(draft: Draft): Draft {
  switch (draft.kind) {
    case "crosstab":
      return { ...draft, crosstab: { ...draft.crosstab, row: draft.crosstab.col, col: draft.crosstab.row } };
    case "means":
      return { ...draft, means: { ...draft.means, outcome: draft.means.group, group: draft.means.outcome } };
    case "correlation":
      return { ...draft, correlation: { x: draft.correlation.y, y: draft.correlation.x } };
    default:
      return draft;
  }
}

export function setModel(draft: Draft, model: "ols" | "logit", dataset: Dataset): Draft {
  const { outcome } = draft.regression;
  const next: Draft = { ...draft, regression: { ...draft.regression, model, event: undefined } };
  if (!outcome) return next;
  const variable = dataset.variable(outcome);
  const slot = slotsFor(next)[0];
  if (!checkFit(slot, variable).ok) return { ...next, regression: { ...next.regression, outcome: undefined } };
  return { ...next, regression: { ...next.regression, event: defaultEvent(model, variable) } };
}

/** Switches analysis type, carrying the current variables over when the new type is still empty. */
export function switchKind(draft: Draft, kind: AnalysisKind, dataset: Dataset): Draft {
  if (kind === draft.kind) return draft;
  const outcome = mainOutcome(draft);
  const explanation = mainExplanation(draft);
  let next: Draft = { ...draft, kind };
  if (slotsFor(next).some((slot) => slotValues(next, slot.id).length > 0)) return next;

  const place = (slotId: string, name: string | undefined) => {
    const slot = slotsFor(next).find((candidate) => candidate.id === slotId);
    if (slot && name && checkFit(slot, dataset.variable(name)).ok) next = assign(next, slotId, name, dataset);
  };
  switch (kind) {
    case "describe":
      place("variable", outcome ?? explanation);
      break;
    case "crosstab":
      place("row", outcome);
      place("col", explanation);
      break;
    case "means":
      place("outcome", outcome);
      place("group", explanation);
      break;
    case "correlation":
      place("y", outcome);
      place("x", explanation);
      break;
    case "regression":
      place("outcome", outcome);
      place("predictor", explanation);
      break;
  }
  return next;
}

function mainOutcome(draft: Draft): string | undefined {
  return {
    describe: draft.describe.variable,
    crosstab: draft.crosstab.row,
    means: draft.means.outcome,
    correlation: draft.correlation.y,
    regression: draft.regression.outcome,
  }[draft.kind];
}

function mainExplanation(draft: Draft): string | undefined {
  return {
    describe: undefined,
    crosstab: draft.crosstab.col,
    means: draft.means.group,
    correlation: draft.correlation.x,
    regression: draft.regression.predictors[0]?.variable,
  }[draft.kind];
}

export function isEmpty(draft: Draft): boolean {
  return slotsFor(draft).every((slot) => slotValues(draft, slot.id).length === 0);
}

/** The first slot still to fill that this variable fits, for the one-click "+" in the browser. */
export function nextSlotFor(draft: Draft, variable: VariableMeta): SlotDef | null {
  if (slotsUsing(draft, variable.name).length > 0) return null;
  const open = slotsFor(draft).filter((slot) => slot.multiple || slotValues(draft, slot.id).length === 0);
  return open.find((slot) => checkFit(slot, variable).ok) ?? null;
}

/** A sensible first analysis for students who do not know where to start. */
export function exampleDraft(draft: Draft, dataset: Dataset): Draft | null {
  const { variables } = dataset.meta;
  const party =
    variables.find((v) => v.level !== "interval" && (v.values?.length ?? 0) <= 4 && v.values?.some((value) => value.tone)) ??
    variables.find((v) => v.level === "nominal" && (v.values?.length ?? 0) <= 5);
  const ordered = variables.find((v) => v.level === "ordinal" && v.topic !== party?.topic && (v.values?.length ?? 0) <= 5);
  const numbers = variables.filter((v) => v.level === "interval");
  const age = numbers.find((v) => v.name.startsWith("age"));
  const outcomeNumber = numbers.find((v) => v !== age);
  let next: Draft = { ...draft };
  const put = (slotId: string, variable: VariableMeta | undefined) => {
    if (variable) next = assign(next, slotId, variable.name, dataset);
  };
  switch (draft.kind) {
    case "describe":
      put("variable", party ?? ordered);
      break;
    case "crosstab":
      put("row", ordered);
      put("col", party);
      break;
    case "means":
      put("outcome", outcomeNumber ?? ordered);
      put("group", party);
      break;
    case "correlation":
      put("y", outcomeNumber);
      put("x", age ?? ordered);
      break;
    case "regression": {
      const binary = variables.find((v) => isZeroOne(v) && v !== party);
      put("outcome", draft.regression.model === "logit" ? binary : (outcomeNumber ?? ordered));
      put("predictor", party);
      put("predictor", age);
      break;
    }
  }
  return draftToSpec(next, dataset) ? next : null;
}
