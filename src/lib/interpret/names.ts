/** Turns variable and category labels into phrases that fit inside a sentence. */
import type { Dataset } from "@/lib/data/dataset";
import type { VariableMeta } from "@/lib/data/types";
import type { AnalysisResult, Category, VarRef } from "@/lib/stats/types";
import { fixed, list, plainLabel, quoted, variableToken } from "./text";

const withoutScaleNote = (label: string) => label.replace(/\s*\(\d[^)]*\)\s*$/, "") || label;

const US_STATE = /^(alabama|california|new york|texas|wyoming)$/i;

/** What one row of the dataset is: a person in a survey, or a state / unit in an aggregate file. */
export interface Unit {
  one: string;
  many: string;
  survey: boolean;
}

export interface Names {
  unit: Unit;
  /** The variable's label, without a trailing "(5-point)" note when that is unambiguous. */
  variable(ref: { name: string; label: string }): string;
  /** A group as a plural noun phrase: "Democrats", `people in the "Some college" group`. */
  group(category: Category, ref: VarRef): string;
  /** What members of a group did, as a past-tense phrase: "voted", `answered "Yes" on *X*`. */
  did(category: Category, ref: VarRef): string;
  /** The same after "more likely to": "vote", `answer "Yes" on *X*`. */
  toDo(category: Category, ref: VarRef): string;
}

const PEOPLE: Record<string, string> = {
  man: "men", men: "men", male: "men", woman: "women", women: "women", female: "women",
  democrat: "Democrats", republican: "Republicans", independent: "Independents",
  liberal: "liberals", moderate: "moderates", conservative: "conservatives",
  "very liberal": "very liberal PEOPLE", "very conservative": "very conservative PEOPLE",
  "somewhat liberal": "somewhat liberal PEOPLE", "somewhat conservative": "somewhat conservative PEOPLE",
  white: "White PEOPLE", black: "Black PEOPLE", hispanic: "Hispanic PEOPLE", asian: "Asian PEOPLE",
  northeast: "PEOPLE in the Northeast", midwest: "PEOPLE in the Midwest", south: "PEOPLE in the South", west: "PEOPLE in the West",
  voted: "PEOPLE who voted", "did not vote": "PEOPLE who did not vote",
};

const DID: Record<string, string> = {
  voted: "voted", "did not vote": "did not vote",
  man: "were men", male: "were men", woman: "were women", female: "were women",
  democrat: "were Democrats", republican: "were Republicans", independent: "were Independents",
  northeast: "lived in the Northeast", midwest: "lived in the Midwest", south: "lived in the South", west: "lived in the West",
};

const ANSWER = /^((strongly|somewhat|definitely|probably|very|not (very|at all|too)) )?(support|oppose|favor|approve|disapprove|agree|disagree|yes|no|neither.*|not sure|don't know)$/i;

export function makeNames(result: AnalysisResult, dataset: Dataset, refs: VarRef[]): Names {
  const labels = dataset.meta.rowLabels;
  const unit: Unit = !labels
    ? { one: "person", many: "people", survey: true }
    : labels.some((label) => US_STATE.test(label))
      ? { one: "state", many: "states", survey: false }
      : { one: "case", many: "cases", survey: false };

  const variable = (ref: { name: string; label: string }) => {
    const short = withoutScaleNote(ref.label);
    const clash = refs.some((other) => other.name !== ref.name && withoutScaleNote(other.label) === short);
    return variableToken(clash ? ref.label : short);
  };
  const metaOf = (ref: VarRef): VariableMeta | null => (dataset.hasVariable(ref.name) ? dataset.variable(ref.name) : null);

  const group = (category: Category, ref: VarRef): string => {
    const label = category.label.trim();
    const { many } = unit;
    if (metaOf(ref)?.values === undefined || label === String(category.code)) {
      const measure = metaOf(ref)?.unit;
      return `${many} at ${label}${measure && !/^[%$]$/.test(measure) ? ` ${measure}` : ""} on ${variable(ref)}`;
    }
    if (unit.survey) {
      const known = PEOPLE[label.toLowerCase()];
      if (known) return known.replace("PEOPLE", many);
      const partisan = /^(strong|weak|not very strong|not so strong) (democrat|republican)$/i.exec(label);
      if (partisan) return `${partisan[1].toLowerCase()} ${PEOPLE[partisan[2].toLowerCase()]}`;
      if (/\bage\b/i.test(ref.label) && /^\d+\s*([-–]|to)\s*\d+$/.test(label)) return `people aged ${label}`;
      const older = /\bage\b/i.test(ref.label) && /^(\d+)\s*(\+|(and|or) (older|over))$/.exec(label);
      if (older) return `people aged ${older[1]} or older`;
    }
    return `${many} in the ${quoted(label)} group`;
  };

  const did = (category: Category, ref: VarRef): string => {
    const label = category.label.trim();
    if (unit.survey) {
      const known = DID[label.toLowerCase()];
      if (known) return known;
      const vote = /\bvoted?\b/i.test(ref.label);
      if (vote && /^(democratic|republican|third-party) candidate$/i.test(label)) return `voted for the ${label.replace(/ Candidate$/, " candidate")}`;
      if (ANSWER.test(label)) return `answered ${quoted(label)} on ${variable(ref)}`;
    }
    return `were in the ${quoted(label)} category of ${variable(ref)}`;
  };

  const toDo = (category: Category, ref: VarRef) =>
    did(category, ref)
      .replace(/^voted\b/, "vote")
      .replace(/^did not vote$/, "have not voted")
      .replace(/^were\b/, "be")
      .replace(/^lived\b/, "live")
      .replace(/^answered\b/, "answer");

  return { unit, variable, group, did, toDo };
}

/** True for a variable whose codes are all 0 or 1, so that its mean is a share. */
export function isZeroOne(ref: VarRef, dataset: Dataset): boolean {
  const values = dataset.hasVariable(ref.name) ? dataset.variable(ref.name).values : undefined;
  return !!values?.length && values.every(({ code }) => code === 0 || code === 1);
}

/** Label of the category coded 1 of a 0/1 variable. */
export function oneCategory(ref: VarRef, dataset: Dataset): Category {
  const match = dataset.hasVariable(ref.name) ? dataset.variable(ref.name).values?.find(({ code }) => code === 1) : undefined;
  return match ?? { code: 1, label: "1" };
}

/** Lowest and highest possible value, when known. */
export function rangeOf(ref: VarRef, dataset: Dataset): { min: number; max: number } | null {
  if (!dataset.hasVariable(ref.name)) return null;
  const meta = dataset.variable(ref.name);
  if (meta.values?.length) {
    const codes = meta.values.map(({ code }) => code);
    return { min: Math.min(...codes), max: Math.max(...codes) };
  }
  return meta.min != null && meta.max != null && meta.max > meta.min ? { min: meta.min, max: meta.max } : null;
}

/** For an ordered variable used as a number: `from 1 ("Strongly disapprove") to 4 ("Strongly approve")`. */
export function scaleNote(ref: VarRef, dataset: Dataset): string | null {
  const range = rangeOf(ref, dataset);
  if (!range) return null;
  const { values, unit } = dataset.variable(ref.name);
  if (values?.length) {
    return `from ${range.min} (${quoted(dataset.labelFor(ref.name, range.min))}) to ${range.max} (${quoted(dataset.labelFor(ref.name, range.max))})`;
  }
  return unit ? null : `from ${fixed(range.min, 0)} to ${fixed(range.max, 0)}`;
}

/** Writes amounts of a numeric variable with its unit. */
export interface Measure {
  /** "48.3 years", "$52,000", "12.4%", or just "2.61". */
  value(text: string): string;
  /** A difference: "4.1 years", "3.2 percentage points", "0.40 points". */
  gap(text: string): string;
}

export function measureOf(ref: VarRef, dataset: Dataset): Measure {
  const unit = dataset.hasVariable(ref.name) ? dataset.variable(ref.name).unit?.trim() : undefined;
  if (unit && /^(%|percent|percentage points?)$/i.test(unit)) {
    return { value: (text) => `${text}%`, gap: (text) => `${text} percentage points` };
  }
  if (unit && /^(\$|dollars|usd)$/i.test(unit)) {
    const dollars = (text: string) => (text.startsWith("\u2212") ? `\u2212$${text.slice(1)}` : `$${text}`);
    return { value: dollars, gap: dollars };
  }
  if (unit) return { value: (text) => `${text} ${unit}`, gap: (text) => `${text} ${unit}` };
  return { value: (text) => text, gap: (text) => `${text} points` };
}

/** "each additional year of X", "each step up in X", for a numeric predictor or an x variable. */
export function oneMore(ref: VarRef, dataset: Dataset, names: Names, step = 1): string {
  const name = names.variable(ref);
  if (ref.level === "ordinal") return step === 1 ? `each step up in ${name}` : `${step} steps up in ${name}`;
  if (isZeroOne(ref, dataset)) return `being in the ${quoted(oneCategory(ref, dataset).label)} category of ${name}`;
  const unit = dataset.hasVariable(ref.name) ? dataset.variable(ref.name).unit?.trim() : undefined;
  const size = fixed(step, 0);
  if (unit && /^(%|percent|percentage points?)$/i.test(unit)) {
    return step === 1 ? `each additional percentage point of ${name}` : `${size} more percentage points of ${name}`;
  }
  if (unit && /^(\$|dollars|usd)$/i.test(unit)) return step === 1 ? `each additional dollar of ${name}` : `$${size} more of ${name}`;
  if (unit) return step === 1 ? `each additional ${singular(unit)} of ${name}` : `${size} more ${unit} of ${name}`;
  return step === 1 ? `each additional point on ${name}` : `${size} more points on ${name}`;
}

const singular = (unit: string) => (/ies$/.test(unit) ? unit.replace(/ies$/, "y") : unit.replace(/([^s])s$/, "$1"));

/** The filters in words: "Gender: Man; Age: 18 to 29". */
export function describeFilters(result: AnalysisResult, dataset: Dataset, names: Names): string {
  return (result.spec.filters ?? [])
    .map((filter) => {
      const ref = dataset.hasVariable(filter.variable) ? dataset.variable(filter.variable) : { name: filter.variable, label: filter.variable };
      const parts: string[] = [];
      if (filter.in) parts.push(list(filter.in.map((code) => (dataset.hasVariable(filter.variable) ? plainLabel(dataset.labelFor(filter.variable, code)) : String(code))), "or"));
      if (filter.min != null && filter.max != null) parts.push(`${filter.min} to ${filter.max}`);
      else if (filter.min != null) parts.push(`${filter.min} or more`);
      else if (filter.max != null) parts.push(`${filter.max} or less`);
      return `${names.variable(ref)}: ${parts.join(", ") || "any answer"}`;
    })
    .join("; ");
}
