import type { Dataset } from "@/lib/data/dataset";
import type { VariableMeta } from "@/lib/data/types";
import { AnalysisError } from "./errors";
import type { Category, ResultWarning, VarRef } from "./types";

/** An interval variable can be used as a set of categories only up to this many distinct values. */
export const MAX_INTERVAL_CATEGORIES = 25;
/** Hard limit on the categories of any grouping variable (50 states plus DC must fit). */
export const MAX_CATEGORIES = 60;

export function requireVariable(dataset: Dataset, name: string): VariableMeta {
  if (!name) throw new AnalysisError("INVALID_SPEC", "Choose a variable first.");
  if (!dataset.hasVariable(name)) {
    throw new AnalysisError("INVALID_SPEC", `There is no variable called "${name}" in ${dataset.meta.shortTitle}.`);
  }
  return dataset.variable(name);
}

export function varRef(variable: VariableMeta): VarRef {
  return { name: variable.name, label: variable.label, level: variable.level };
}

export function formatCode(value: number): string {
  return String(Number(value.toPrecision(6)));
}

/** The label of a value: its value label when there is one, otherwise the number itself. */
export function valueLabel(variable: VariableMeta, code: number): string {
  return variable.values?.find((value) => value.code === code)?.label ?? formatCode(code);
}

export function categoryFor(variable: VariableMeta, code: number): Category {
  const match = variable.values?.find((value) => value.code === code);
  const category: Category = { code, label: match?.label ?? formatCode(code) };
  if (match?.tone) category.tone = match.tone;
  return category;
}

/** Distinct values in ascending order, or null when there are more than `limit`. */
export function distinctValues(values: Float64Array, limit: number): number[] | null {
  const seen = new Set<number>();
  for (let i = 0; i < values.length; i++) {
    if (!seen.has(values[i])) {
      seen.add(values[i]);
      if (seen.size > limit) return null;
    }
  }
  return [...seen].sort((a, b) => a - b);
}

export interface Coded {
  categories: Category[];
  /** Position of each case in `categories`. */
  index: Int32Array;
  /** Labelled categories that no case falls into. */
  empty: Category[];
}

/** Splits cases into the categories that are present among them. */
export function codeCategories(variable: VariableMeta, values: Float64Array): Coded {
  const limit = variable.level === "interval" ? MAX_INTERVAL_CATEGORIES : MAX_CATEGORIES;
  const codes = distinctValues(values, limit);
  if (!codes) {
    throw new AnalysisError(
      "TOO_MANY_CATEGORIES",
      variable.level === "interval"
        ? `"${variable.label}" takes too many different values to use as groups. Use a version of it grouped into categories, or treat it as a number in a correlation or regression.`
        : `"${variable.label}" has more than ${MAX_CATEGORIES} categories, which is too many to compare. Choose a variable with fewer categories.`,
    );
  }
  const position = new Map(codes.map((code, i) => [code, i]));
  const index = new Int32Array(values.length);
  for (let i = 0; i < values.length; i++) index[i] = position.get(values[i])!;
  return {
    categories: codes.map((code) => categoryFor(variable, code)),
    index,
    empty: (variable.values ?? []).filter((v) => !position.has(v.code)).map((v) => categoryFor(variable, v.code)),
  };
}

export function emptyCategoryWarning(variable: VariableMeta, empty: Category[]): ResultWarning[] {
  if (empty.length === 0) return [];
  const names = empty.map((category) => `"${category.label}"`).join(", ");
  return [
    {
      code: "EMPTY_CATEGORY",
      message: `No cases in this analysis fall into ${names} of "${variable.label}", so ${empty.length === 1 ? "that category is" : "those categories are"} left out.`,
    },
  ];
}

const isZeroOne = (codes: number[]) => codes.length > 0 && codes.every((code) => code === 0 || code === 1);

/** True for a variable whose values are all 0 or 1, so that its mean is a proportion. */
export function isBinary01(variable: VariableMeta, values: Float64Array): boolean {
  const present = distinctValues(values, 2);
  if (!present || !isZeroOne(present)) return false;
  return !variable.values || isZeroOne(variable.values.map((value) => value.code));
}

/**
 * Checks that a variable may be treated as a number. Returns the warning to show, if any.
 * `advice` completes the error message with what to do instead.
 */
export function requireNumeric(variable: VariableMeta, values: Float64Array, advice: string): ResultWarning[] {
  if (variable.level === "interval" || isBinary01(variable, values)) return [];
  if (variable.level === "ordinal") {
    const codes = variable.values?.map((value) => value.code);
    const range = codes?.length ? ` (${Math.min(...codes)} to ${Math.max(...codes)})` : "";
    return [
      {
        code: "ORDINAL_AS_NUMERIC",
        message: `"${variable.label}" is an ordered set of categories. Its codes${range} are being treated as a numeric scale, which assumes the steps between categories are equal.`,
      },
    ];
  }
  throw new AnalysisError(
    "WRONG_LEVEL",
    `"${variable.label}" is a set of unordered categories, so its codes are not amounts and cannot be averaged. ${advice}`,
  );
}

export function smallGroupWarning(names: string[], what = "group"): ResultWarning[] {
  if (names.length === 0) return [];
  const shown = names.slice(0, 5).map((name) => `"${name}"`).join(", ");
  const rest = names.length > 5 ? ` and ${names.length - 5} more` : "";
  return [
    {
      code: "SMALL_GROUP",
      message: `Fewer than 30 cases in ${shown}${rest}. Estimates for ${names.length === 1 ? `this ${what}` : `these ${what}s`} are imprecise.`,
    },
  ];
}
