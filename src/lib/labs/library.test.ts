import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ResultTables } from "@/components/workspace/tables";
import { gradeSubmission, maxScoreOf, questionsOf } from "@/lib/assignments/grade";
import type { Answer, Answers, LabTemplate, Question } from "@/lib/assignments/types";
import type { Dataset } from "@/lib/data/dataset";
import { loadPublicDataset } from "@/lib/data/load-node";
import { interpret } from "@/lib/interpret";
import { parseContentAndKeys } from "@/lib/server/schemas";
import { runAnalysis } from "@/lib/stats";
import type { AnalysisSpec } from "@/lib/stats/types";
import { buildLibrary, generatedSource } from "./authoring/build";
import type { Check } from "./authoring/compose";
import { LIBRARY } from "./library.generated";
import { getLabTemplate, listLabTemplates } from "./index";

const root = process.cwd();
const REBUILD = "Run `npx tsx scripts/build-labs.ts` and review the changed keys.";

const datasets = new Map<string, Dataset>();
function dataset(id: string): Dataset {
  if (!datasets.has(id)) datasets.set(id, loadPublicDataset(id, root));
  return datasets.get(id)!;
}

const built = buildLibrary(dataset);
const checksOf = new Map(built.map(({ template, checks }) => [template.id, checks]));
const cases = LIBRARY.map((lab) => ({ name: `${lab.order}. ${lab.title}`, lab }));
const checkFor = (lab: LabTemplate, question: Question): Check | undefined => checksOf.get(lab.id)?.[question.id];

/** Follows every prompt: runs what it asks for and types the figure on the screen. */
function modelAnswer(lab: LabTemplate, question: Question): Answer {
  const key = lab.keys[question.id];
  const check = checkFor(lab, question);
  if (check?.type === "numeric") return { type: "numeric", value: check.reading.screen };
  if (check?.type === "analysis") return { type: "analysis", spec: check.spec };
  if (key.type === "choice") return { type: "choice", optionId: key.optionId };
  return { type: "text", text: "An answer in the student's own words." };
}

function modelAnswers(lab: LabTemplate): Answers {
  return Object.fromEntries(questionsOf(lab.content).map((question) => [question.id, modelAnswer(lab, question)]));
}

/** Everything a student can read on the results panel for an analysis: the tables, and the reading where the lab shows it. */
function screenText(id: string, spec: AnalysisSpec, withReading: boolean): string {
  const data = dataset(id);
  const result = runAnalysis(data, spec);
  const tables = (["column", "row"] as const).map((percent) => renderToStaticMarkup(createElement(ResultTables, { result, dataset: data, percent, showCounts: false })));
  const { headline, details } = interpret(result, data);
  return ` ${[...tables, ...(withReading ? [headline, ...details] : [])].join(" ").replace(/<[^>]+>/g, " ").replace(/\*+/g, " ").replace(/&lt;/g, "<")} `;
}

/** The figure as a whole number, not as part of a longer one (15.3 inside 115.34). */
const contains = (text: string, figure: string) => new RegExp(`(^|[^\\d.,\\u2212])${figure.replace(/[.$]/g, "\\$&")}(?![\\d%]|[.,]\\d)`).test(text);

describe("the generated library", () => {
  it("is up to date with the definitions and the datasets", () => {
    const file = path.join(root, "src/lib/labs/library.generated.ts");
    expect(existsSync(file)).toBe(true);
    expect(readFileSync(file, "utf8") === generatedSource(built), `The answer keys are out of date. ${REBUILD}`).toBe(true);
  });

  it("lists ten labs in order, without content or keys", () => {
    const list = listLabTemplates();
    expect(list.map((lab) => lab.order)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(list.map((lab) => lab.id)).toEqual(LIBRARY.map((lab) => lab.id));
    for (const lab of list) {
      expect(lab).not.toHaveProperty("keys");
      expect(lab).not.toHaveProperty("content");
      expect(getLabTemplate(lab.id)?.keys).toBeDefined();
    }
    // One lab reads a margin of error off the reading; the others work with it hidden.
    expect(list.filter((lab) => lab.showReadings).map((lab) => lab.id)).toEqual(["lab-03-samples-and-weights"]);
  });

  // Assignments copied from the library keep these ids. Add to this list; do not rename.
  it("keeps its ids", () => {
    expect(LIBRARY.map((lab) => `${lab.id}: ${questionsOf(lab.content).map((question) => question.id).join(" ")}`)).toMatchInlineSnapshot(`
      [
        "lab-01-getting-started: cases-total cases-variable cases-finding codebook-missing codebook-home levels-region levels-residence levels-interval table-run table-mail table-base table-write",
        "lab-02-describing-variables: educ-run educ-cumulative educ-median nominal-summary household-mean household-median household-skew income-cap age-sd age-iqr hours-sd hours-compare age-write",
        "lab-03-samples-and-weights: weights-off weights-on weights-why ci-run ci-low ci-meaning ci-state ci-size measure-voted measure-why measure-official measure-write",
        "lab-04-crosstabs: setup-roles age-run age-young age-gap row-percent row-words row-which educ-run educ-pattern method-west method-pattern residence-write",
        "lab-05-controlled-comparisons: metro-run metro-gap metro-control-run metro-control-gap metro-meaning home-run home-gap home-meaning degree-young degree-old degree-pattern degree-write",
        "lab-06-chi-square: null sex-run sex-gap sex-p sex-v educ-v strength-compare method-v state-run state-p state-meaning significant-write",
        "lab-07-comparing-means: when-means age-run age-diff age-ci hours-diff hours-meaning hours-filter hours-filter-meaning income-diff income-overlap method-age means-write",
        "lab-08-correlation: trump-run trump-r trump-meaning trump-slope trump-predict trump-intercept trump-r2 outlier-find outlier-r outlier-meaning ecological-turnout ecological-write",
        "lab-09-multiple-regression: income-run income-b income-units both-run both-income both-why both-college fit-adj fit-predict fit-compare fit-write",
        "lab-10-logistic-regression: why-logit college-run college-or college-chance or-meaning full-run home-or age-or correct metro-alone metro-held metro-meaning model-write",
      ]
    `);
  });
});

describe.each(cases)("$name", ({ lab }) => {
  const questions = questionsOf(lab.content);
  const text = questions.filter((question) => question.type === "text");
  const maxAutomatic = maxScoreOf(lab.content) - text.reduce((sum, question) => sum + question.points, 0);

  it("passes the server's validation", () => {
    const parsed = parseContentAndKeys(lab.content, lab.keys);
    expect(parsed.content).toEqual(lab.content);
    expect(parsed.keys).toEqual(lab.keys);
  });

  it("has a key of the right type for every question, and no others", () => {
    expect(new Set(questions.map((question) => question.id)).size).toBe(questions.length);
    expect(Object.keys(lab.keys).sort()).toEqual(questions.map((question) => question.id).sort());
    for (const question of questions) expect(lab.keys[question.id].type, question.id).toBe(question.type);
  });

  it("follows the library's design rules", () => {
    expect(lab.objectives.length).toBeGreaterThanOrEqual(3);
    expect(lab.objectives.length).toBeLessThanOrEqual(4);
    expect(lab.content.sections.length).toBeGreaterThanOrEqual(2);
    expect(lab.content.sections.length).toBeLessThanOrEqual(4);
    expect(questions.length).toBeGreaterThanOrEqual(9);
    expect(questions.length).toBeLessThanOrEqual(14);
    expect(maxScoreOf(lab.content)).toBeGreaterThanOrEqual(20);
    expect(maxScoreOf(lab.content)).toBeLessThanOrEqual(30);
    expect(text.length).toBeLessThanOrEqual(2);
    expect(maxAutomatic).toBeGreaterThan(maxScoreOf(lab.content) / 2);
    for (const question of questions) {
      const key = lab.keys[question.id];
      if (key.type === "text") expect(key.rubric && key.sampleAnswer, question.id).toBeTruthy();
      else expect(key.explanation?.length ?? 0, question.id).toBeGreaterThan(30);
      if (question.type === "choice") expect(question.options.length, question.id).toBe(4);
    }
  });

  it("uses only plain Markdown, with every placeholder filled in", () => {
    const everything = JSON.stringify({ ...lab, keys: Object.values(lab.keys).map((key) => ({ ...key, requirement: undefined })) });
    expect(everything).not.toMatch(/\[\[|\]\]|<<|>>|undefined|NaN|\[object|<[a-z]+>|!\[|\\n#|\\n\|/);
  });

  it("asks only for analyses that run", () => {
    for (const question of questions) {
      const key = lab.keys[question.id];
      if (key.type !== "analysis") continue;
      const check = checkFor(lab, question);
      expect(check?.type, question.id).toBe("analysis");
      if (check?.type !== "analysis") continue;
      const { requirement } = key;
      const names = [...Object.values(requirement.variables), ...(requirement.predictors ?? []), ...(requirement.filters ?? []).map((filter) => filter.variable)];
      for (const name of names) expect(dataset(lab.dataset).hasVariable(name!), `${question.id}: ${name}`).toBe(true);
      expect(check.spec.dataset).toBe(lab.dataset);
      expect(runAnalysis(dataset(lab.dataset), check.spec).sample.nValid).toBeGreaterThan(0);
    }
  });

  // A new assignment hides the reading, so a figure may come from it only in a lab that turns it on.
  it("asks only for figures that are on the student's screen", () => {
    const withReading = lab.showReadings === true;
    const screens = new Map<string, string>();
    for (const question of questions) {
      const check = checkFor(lab, question);
      if (check?.type !== "numeric") continue;
      for (const { text: figure, spec } of check.reading.shown) {
        const id = JSON.stringify(spec);
        if (!screens.has(id)) screens.set(id, screenText(lab.dataset, spec, withReading));
        expect(contains(screens.get(id)!, figure), `${question.id}: ${figure} is not shown for ${id}${withReading ? "" : " with the reading hidden"}`).toBe(true);
      }
    }
  });

  it("shows the reading exactly when its text sends students there", () => {
    const text = [lab.description, ...lab.content.sections.flatMap((section) => [section.body ?? "", ...section.questions.flatMap((question) => [question.prompt, question.hint ?? ""])])];
    expect(lab.showReadings === true).toBe(text.some((part) => /what this shows/i.test(part)));
  });

  it("accepts the figure on the screen, and nothing a full step away from it", () => {
    for (const question of questions) {
      const check = checkFor(lab, question);
      if (question.type !== "numeric" || check?.type !== "numeric") continue;
      const { screen, exact, decimals } = check.reading;
      const step = 10 ** -decimals;
      expect(question.decimals, question.id).toBe(decimals);
      const earned = (value: number) => gradeSubmission(lab.content, lab.keys, { [question.id]: { type: "numeric", value } }).questions[question.id].autoScore;
      expect(earned(screen), `${question.id}: ${screen}`).toBe(question.points);
      expect(earned(Number(exact.toFixed(decimals))), `${question.id}: ${exact}`).toBe(question.points);
      // Subtracting rounded figures can end one step away from the exact answer, so only the far side is checked there.
      expect(earned(Math.max(screen, exact) + 1.1 * step), question.id).toBe(0);
      expect(earned(Math.min(screen, exact) - 1.1 * step), question.id).toBe(0);
      if (check.reading.shown.length === 1) {
        expect(earned(screen + step), question.id).toBe(0);
        expect(earned(screen - step), question.id).toBe(0);
      }
    }
  });

  it("gives a student who follows the prompts full automatic credit", () => {
    const graded = gradeSubmission(lab.content, lab.keys, modelAnswers(lab));
    for (const question of questions) {
      expect(graded.questions[question.id].autoScore, question.id).toBe(question.type === "text" ? null : question.points);
    }
    expect(graded.score).toBe(maxAutomatic);
    expect(graded.pendingManual).toBe(text.length);
  });

  it("gives half credit for swapped rows and columns", () => {
    for (const question of questions) {
      const check = checkFor(lab, question);
      if (check?.type !== "analysis" || check.spec.kind !== "crosstab") continue;
      const { row, col } = check.spec;
      const swapped: Answer = { type: "analysis", spec: { ...check.spec, row: col, col: row } };
      const result = gradeSubmission(lab.content, lab.keys, { [question.id]: swapped }).questions[question.id];
      expect(result.autoScore, question.id).toBe(question.points / 2);
      expect(result.feedback, question.id).toMatch(/row|column|swap/i);
    }
  });

  it("points out a proportion entered instead of a percentage", () => {
    for (const question of questions) {
      const check = checkFor(lab, question);
      if (question.type !== "numeric" || question.unit !== "%" || check?.type !== "numeric") continue;
      const result = gradeSubmission(lab.content, lab.keys, { [question.id]: { type: "numeric", value: check.reading.screen / 100 } }).questions[question.id];
      expect(result.autoScore, question.id).toBe(0);
      expect(result.feedback, question.id).toMatch(/percentage or a proportion/);
    }
  });
});
