/** The "Keep in mind" list: each caution appears only when it applies, and names the specifics. */
import type { Dataset } from "@/lib/data/dataset";
import { variablesInSpec } from "@/lib/stats/spec";
import type { AnalysisResult, ResultWarning, WarningCode } from "@/lib/stats/types";
import type { Names } from "./names";
import { bold, count, percent, quoted, sentences, shortList } from "./text";

/** Share of eligible respondents that must be missing before it is worth a caution, in percent. */
const MISSING_SHARE = 10;
/** Groups smaller than this are called small (the engine uses the same number). */
export const SMALL_GROUP = 30;

/** "Statistically significant" is not "large". Only for slight effects in samples of 1,000 or more. */
export function practicalCaution(n: number, effect: string, names: Names): string | null {
  if (n < 1000) return null;
  return `${bold("Statistically significant does not mean large.")} With ${count(n)} ${names.unit.many} in the analysis, even very small differences pass the test. Judge this one by its size: ${effect}.`;
}

/** A variable not in the analysis that could plausibly lie behind the relationship. */
export function thirdVariable(result: AnalysisResult, dataset: Dataset): { name: string; label: string } | null {
  const used = variablesInSpec(result.spec);
  const topics = new Set(used.filter((name) => dataset.hasVariable(name)).map((name) => dataset.variable(name).topic));
  const usedLabels = used.map((name) => (dataset.hasVariable(name) ? dataset.variable(name).label.toLowerCase() : ""));
  for (const word of ["education", "age", "ideology", "party identification", "income", "region", "gender"]) {
    const isWord = new RegExp(`\\b${word}\\b`, "i");
    if (usedLabels.some((label) => isWord.test(label))) continue;
    const found = dataset.meta.variables.find(
      (variable) => isWord.test(variable.label) && !used.includes(variable.name) && (/demograph/i.test(variable.topic) || !topics.has(variable.topic)),
    );
    if (found) return found;
  }
  return null;
}

const example = (result: AnalysisResult, dataset: Dataset, names: Names) => {
  const third = thirdVariable(result, dataset);
  return third ? `, such as ${names.variable(third)},` : "";
};

/** Association is not causation, for comparisons of groups. */
export function groupCausation(result: AnalysisResult, dataset: Dataset, names: Names, controlled?: string): string {
  const also = example(result, dataset, names);
  return sentences(
    `${bold("A difference between groups is not proof of a cause.")}`,
    controlled
      ? `Holding ${controlled} constant rules out only that one alternative. The groups may still differ in other ways${also} that could account for some or all of the gap.`
      : `The groups may also differ in other ways${also} that could account for some or all of the gap.`,
  );
}

export function slopeCausation(result: AnalysisResult, dataset: Dataset, names: Names, higher: string): string {
  const also = example(result, dataset, names);
  return `${bold("Correlation is not causation.")} ${names.unit.many === "people" ? "People" : `The ${names.unit.many}`} with higher values of ${higher} may also differ in other ways${also} that could account for some or all of this pattern.`;
}

/** Small groups by name; `where` completes "There are fewer than 30 people in ...". */
export function smallGroupCaution(groups: string[], names: Names): string | null {
  if (groups.length === 0) return null;
  return `${bold("Small groups.")} There are fewer than ${SMALL_GROUP} ${names.unit.many} in ${shortList(groups)}. ${
    names.unit.survey
      ? `Numbers for ${groups.length === 1 ? "this group" : "these groups"} could change a lot with a different sample.`
      : `One or two unusual ${names.unit.many} could change the numbers for ${groups.length === 1 ? "this group" : "these groups"} a lot.`
  }`;
}

export function ordinalCaution(refs: string[]): string | null {
  if (refs.length === 0) return null;
  return `${refs.length === 1 ? `${refs[0]} is a set of ordered categories that is` : `${shortList(refs)} are sets of ordered categories that are`} being treated as ${refs.length === 1 ? "a number" : "numbers"}. That assumes that every step from one category to the next is the same size, which may not be true.`;
}

/** Engine warnings that need no numbers from the result, in plain words. */
export function engineCautions(result: AnalysisResult, names: Names, handled: WarningCode[] = []): string[] {
  const out: string[] = [];
  for (const warning of result.warnings) {
    if (handled.includes(warning.code)) continue;
    const text = restate(warning, result, names);
    if (text && !out.includes(text)) out.push(text);
  }
  return out;
}

function restate(warning: ResultWarning, result: AnalysisResult, names: Names): string | null {
  const { many } = names.unit;
  const inQuotes = [...warning.message.matchAll(/"([^"]+)"/g)].map((match) => quoted(match[1]));
  switch (warning.code) {
    case "SMALL_GROUP": {
      const { nValid } = result.sample;
      if (nValid < SMALL_GROUP) {
        return `${bold("Very few cases.")} Only ${count(nValid)} ${nValid === 1 ? names.unit.one : many} ${nValid === 1 ? "is" : "are"} in this analysis, so the results are very uncertain.`;
      }
      return smallGroupCaution(inQuotes.length ? inQuotes : ["at least one group"], names);
    }
    case "SMALL_EXPECTED_COUNTS":
      return `Many cells ${result.kind === "crosstab" && result.layers ? "in at least one of the tables" : "of the table"} have very few ${many} in them, so the chi-square test ${result.kind === "crosstab" && result.layers ? "there" : ""} may not be reliable. Combining categories would help.`.replace("test  may", "test may");
    case "ORDINAL_AS_NUMERIC":
      return "An ordered set of categories is being treated as a number. That assumes that every step from one category to the next is the same size, which may not be true.";
    case "MANY_CATEGORIES":
      return "This table has many categories, so look for the broad pattern rather than reading every number. A version with fewer categories may be clearer.";
    case "EMPTY_CATEGORY": {
      // The message lists the categories and then the variable.
      const categories = inQuotes.slice(0, -1);
      return categories.length > 0
        ? `No ${many} in this analysis ${names.unit.survey ? "are" : "fall"} in ${shortList(categories)}, so ${categories.length === 1 ? "that category is" : "those categories are"} left out.`
        : `One or more categories have no ${many} in this analysis and are left out.`;
    }
    case "NOT_CONVERGED":
      return `${bold("Do not rely on these estimates.")} The computer did not settle on a final answer. Try fewer predictors or larger categories.`;
    case "SEPARATION":
      return `${bold("Some estimates cannot be trusted.")} For some ${many}, the predictors predict the outcome perfectly, which leaves the model without a sensible estimate. Combine categories or remove the predictor responsible.`;
    default:
      return null;
  }
}

/** Missing answers, the survey weight, and the like. These close every list. */
export function sampleCautions(result: AnalysisResult, dataset: Dataset, names: Names): string[] {
  const { nTotal, nEligible, nMissing, nValid, weighted, weightLabel } = result.sample;
  const out: string[] = [];
  const { many, survey } = names.unit;
  const share = nEligible > 0 ? (100 * nMissing) / nEligible : 0;
  if (share >= MISSING_SHARE) {
    const several = variablesInSpec({ ...result.spec, filters: [] }).length > 1;
    out.push(
      `${bold("Missing answers.")} ${count(nMissing)} of ${count(nEligible)} ${many} (${percent(share)}) are left out because they have no answer on ${several ? "at least one of these variables" : "this variable"}. If they differ from the ${count(nValid)} who remain, the results could be misleading.${several && survey ? " Some questions are asked of only part of the sample, or apply only to some people." : ""}`
        .replace("who remain", survey ? "who remain" : "that remain"),
    );
  }
  const noWeight = nTotal - nEligible;
  if (weighted && !result.spec.filters?.length && (100 * noWeight) / nTotal >= MISSING_SHARE) {
    out.push(
      `${count(noWeight)} of ${count(nTotal)} ${many} (${percent((100 * noWeight) / nTotal)}) are left out because they have no ${weightLabel?.toLowerCase() ?? "survey weight"}. Typically these are ${many} who did not take that part of the survey.`,
    );
  }
  if (weighted) {
    out.push("Results are weighted so that the sample better represents the population the survey is about. Counts (n) are the actual numbers of people who took part.");
  } else if (dataset.hasWeights) {
    out.push("Survey weights are off, so these numbers describe the people who took the survey. Turn weights on to describe the population.");
  }
  if (!survey && result.kind !== "describe") {
    out.push(`These rows are ${many}, not a random sample of people. Read the significance test as a rough guide, and do not assume that a pattern among ${many} also holds among individual people.`);
  }
  return out;
}
