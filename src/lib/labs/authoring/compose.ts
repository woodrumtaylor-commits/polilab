/**
 * Building blocks for lab definitions. They keep each question beside its key, fill in variable names
 * from the codebook, and refuse questions that break the rules in docs/LABS.md.
 *
 * In any text, [[age4]] becomes "**Age group (4 categories)** (`age4`)" and <<age4>> becomes "`age4`".
 */
import { requirementFromSpec, type RequirementOptions } from "@/lib/assignments/requirement";
import type { AnswerKey, AnswerKeys, AssignmentSection, LabTemplate, Question } from "@/lib/assignments/types";
import type { Dataset } from "@/lib/data/dataset";
import { variablesInSpec } from "@/lib/stats/spec";
import type { AnalysisSpec } from "@/lib/stats/types";
import type { LabReader } from "./reader";
import { need, type Reading } from "./reading";

/** What the tests need to play a student: kept out of the generated file. */
export type Check = { type: "numeric"; reading: Reading } | { type: "analysis"; spec: AnalysisSpec };

interface Item {
  question: Question;
  key: AnswerKey;
  check?: Check;
}

interface Common {
  id: string;
  points: number;
  prompt: string;
  hint?: string;
}

interface SectionDefinition {
  id: string;
  title: string;
  body: string;
  items: Item[];
}

type LabBody = Omit<LabTemplate, "id" | "order" | "dataset" | "content" | "keys"> & { sections: SectionDefinition[] };

export interface LabDefinition {
  /** Stable: assignments remember the template they came from. */
  id: string;
  dataset: string;
  /** `load` gives access to the other dataset for a figure quoted in an explanation. */
  build(reader: LabReader, load: (dataset: string) => LabReader): LabBody;
}

export interface BuiltLab {
  template: LabTemplate;
  /** Keyed by question id. */
  checks: Record<string, Check>;
}

const WORDS = ["", "one", "two", "three"];

function precision({ decimals, exact }: Reading): string {
  if (decimals === 0) return Number.isInteger(exact) ? "Enter a whole number." : "Round to the nearest whole number.";
  return `Give your answer to ${WORDS[decimals]} decimal place${decimals === 1 ? "" : "s"}.`;
}

/** A number to read off the screen. The sentence about rounding is added to the prompt. */
export function numeric({ reading, unit, explanation, prompt, ...common }: Common & { reading: Reading; unit?: string; explanation: string }): Item {
  return {
    question: { type: "numeric", ...common, prompt: `${prompt} ${precision(reading)}`, decimals: reading.decimals, ...(unit ? { unit } : {}) },
    key: { type: "numeric", value: reading.exact, tolerance: reading.tolerance, explanation },
    check: { type: "numeric", reading },
  };
}

type Option = string | { text: string; correct: boolean };
/** The correct option. */
export const right = (text: string): Option => ({ text, correct: true });
/** An option that is correct only when the data say so. */
export const rightIf = (correct: boolean, text: string): Option => ({ text, correct });

export function choice({ options, explanation, ...common }: Common & { options: Option[]; explanation: string }): Item {
  const list = options.map((option, i) => ({ id: "abcdefgh"[i], ...(typeof option === "string" ? { text: option, correct: false } : option) }));
  const correct = list.filter((option) => option.correct);
  need(correct.length === 1, `Question "${common.id}" has ${correct.length} correct options; it needs exactly one.`);
  need(new Set(list.map((option) => option.text)).size === list.length, `Question "${common.id}" repeats an option.`);
  return {
    question: { type: "choice", ...common, options: list.map(({ id, text }) => ({ id, text })) },
    key: { type: "choice", optionId: correct[0].id, explanation },
  };
}

export function analysis({ spec, require, explanation, ...common }: Common & { spec: AnalysisSpec; require?: RequirementOptions; explanation: string }): Item {
  return {
    question: { type: "analysis", ...common },
    key: { type: "analysis", requirement: requirementFromSpec(spec, require), explanation },
    check: { type: "analysis", spec },
  };
}

/** Graded by hand. */
export function written({ rubric, sampleAnswer, ...common }: Common & { rubric: string; sampleAnswer: string }): Item {
  return { question: { type: "text", ...common }, key: { type: "text", rubric, sampleAnswer } };
}

export const section = (id: string, title: string, body: string, items: Item[]): SectionDefinition => ({ id, title, body, items });

/** Fills in variable names and joins the line breaks used in the source; blank lines and list items stay. */
function render(raw: string, dataset: Dataset): string {
  const known = (name: string) => {
    need(dataset.hasVariable(name), `Text mentions "${name}", which is not in ${dataset.id}.`);
    return name;
  };
  return raw
    .replace(/\[\[(\w+)\]\]/g, (_, name: string) => `**${dataset.variable(known(name)).label}** (\`${name}\`)`)
    .replace(/<<(\w+)>>/g, (_, name: string) => `\`${known(name)}\``)
    .trim()
    .split(/\n\s*\n/)
    .map((paragraph) =>
      paragraph
        .split(/\n\s*(?=- )/)
        .map((line) => line.trim().replace(/\s*\n\s*/g, " "))
        .join("\n"),
    )
    .join("\n\n");
}

function renderDeep<T>(value: T, dataset: Dataset): T {
  if (typeof value === "string") return render(value, dataset) as T;
  if (Array.isArray(value)) return value.map((item) => renderDeep(item, dataset)) as T;
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, renderDeep(v, dataset)])) as T;
  return value;
}

/** A numeric or analysis prompt must say which variables, weights and filters to use. */
function checkPrompt({ id, prompt }: Question, check: Check | undefined, dataset: Dataset): void {
  if (!check) return;
  for (const spec of check.type === "numeric" ? check.reading.shown.map(({ spec }) => spec) : [check.spec]) {
    for (const name of variablesInSpec(spec)) need(prompt.includes(`\`${name}\``), `The prompt of "${id}" does not name ${name}.`);
    if (dataset.hasWeights && !spec.weighted) need(/weights/i.test(prompt), `The prompt of "${id}" does not say that weights are off.`);
    if (spec.filters?.length) need(/filter/i.test(prompt), `The prompt of "${id}" does not mention the filter.`);
  }
}

export function buildLab(definition: LabDefinition, order: number, load: (dataset: string) => LabReader): BuiltLab {
  const { dataset } = load(definition.dataset);
  try {
    const { sections, ...about } = definition.build(load(definition.dataset), load);
    const keys: AnswerKeys = {};
    const checks: Record<string, Check> = {};
    const content: AssignmentSection[] = sections.map(({ id, title, body, items }) => ({
      id,
      title,
      body: render(body, dataset),
      questions: items.map((item) => {
        const question = renderDeep(item.question, dataset);
        need(!(question.id in keys), `Two questions share the id "${question.id}".`);
        checkPrompt(question, item.check, dataset);
        keys[question.id] = renderDeep(item.key, dataset);
        if (item.check) checks[question.id] = item.check;
        return question;
      }),
    }));
    const template: LabTemplate = { id: definition.id, order, ...renderDeep(about, dataset), dataset: definition.dataset, content: { sections: content }, keys };
    return { template, checks };
  } catch (error) {
    if (error instanceof Error) error.message = `Lab "${definition.id}": ${error.message}`;
    throw error;
  }
}
