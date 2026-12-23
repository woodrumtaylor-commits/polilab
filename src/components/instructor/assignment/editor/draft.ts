/**
 * The question editor's working copy: one record per question that holds the question and its key together,
 * with numbers as the text being typed. Pure functions only, so all of it is tested without a browser.
 */
import type {
  AnalysisRequirement,
  AnswerKey,
  AnswerKeys,
  AssignmentContent,
  Question,
  QuestionType,
} from "@/lib/assignments/types";
import type { Dataset } from "@/lib/data/dataset";
import type { AnalysisSpec, Filter } from "@/lib/stats/types";
import { defaultPredictor } from "@/components/workspace/draft";
import { describeRequirement } from "@/lib/assignments/requirement";
import { describeNumericKey, formatNumber } from "../format";

export interface DraftOption {
  id: string;
  text: string;
}

/** Fields that do not apply to the question's type stay empty and are never saved. */
export interface DraftQuestion {
  id: string;
  type: QuestionType;
  prompt: string;
  points: string;
  hint: string;
  /* numeric */
  value: string;
  tolerance: string;
  unit: string;
  decimals: string;
  /* choice */
  options: DraftOption[];
  correctId: string | null;
  /* analysis */
  requirement: AnalysisRequirement | null;
  /* key text */
  explanation: string;
  rubric: string;
  sampleAnswer: string;
}

export interface DraftSection {
  id: string;
  title: string;
  body: string;
  questions: DraftQuestion[];
}

export type Draft = DraftSection[];

export interface Payload {
  content: AssignmentContent;
  keys: AnswerKeys;
}

/* ---------------------------------------------------------------- numbers */

/** Reads a typed number: "45.3", "1,500", "-0.2", "−0.2". Null when it is not one (including "45,3" and "45%"). */
export function parseNumber(text: string): number | null {
  let clean = text.trim().replace(/^[−–]/, "-");
  if (/^[-+]?\d{1,3}(,\d{3})+(\.\d*)?$/.test(clean)) clean = clean.replaceAll(",", "");
  if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(clean)) return null;
  const value = Number(clean);
  return Number.isFinite(value) ? value : null;
}

/* ------------------------------------------------------------- conversion */

export function toDraft({ content, keys }: Payload): Draft {
  return content.sections.map((section) => ({
    id: section.id,
    title: section.title,
    body: section.body ?? "",
    questions: section.questions.map((question) => toDraftQuestion(question, Object.hasOwn(keys, question.id) ? keys[question.id] : undefined)),
  }));
}

function toDraftQuestion(question: Question, key: AnswerKey | undefined): DraftQuestion {
  const draft: DraftQuestion = {
    ...blankFields,
    id: question.id,
    type: question.type,
    prompt: question.prompt,
    points: String(question.points),
    hint: question.hint ?? "",
  };
  if (question.type === "numeric") {
    draft.unit = question.unit ?? "";
    draft.decimals = question.decimals === undefined ? "" : String(question.decimals);
  }
  if (question.type === "choice") draft.options = question.options.map(({ id, text }) => ({ id, text }));
  if (!key || key.type !== question.type) return draft;
  if (key.type === "text") return { ...draft, rubric: key.rubric ?? "", sampleAnswer: key.sampleAnswer ?? "" };
  draft.explanation = key.explanation ?? "";
  if (key.type === "numeric") return { ...draft, value: String(key.value), tolerance: String(key.tolerance) };
  if (key.type === "choice") return { ...draft, correctId: key.optionId };
  return { ...draft, requirement: key.requirement };
}

/** Call only when `findIssues` reports nothing. */
export function toPayload(draft: Draft): Payload {
  const keys: AnswerKeys = {};
  const sections = draft.map((section) => ({
    id: section.id,
    title: section.title.trim(),
    ...filled("body", section.body),
    questions: section.questions.map((question) => {
      keys[question.id] = toKey(question);
      return toQuestion(question);
    }),
  }));
  return { content: { sections }, keys };
}

function filled<K extends string>(name: K, text: string): Partial<Record<K, string>> {
  return text.trim() ? ({ [name]: text } as Record<K, string>) : {};
}

function toQuestion(draft: DraftQuestion): Question {
  const base = { id: draft.id, prompt: draft.prompt, points: parseNumber(draft.points) ?? 0, ...filled("hint", draft.hint) };
  switch (draft.type) {
    case "numeric":
      return { ...base, type: "numeric", ...filled("unit", draft.unit.trim()), ...(draft.decimals ? { decimals: Number(draft.decimals) } : {}) };
    case "choice":
      return { ...base, type: "choice", options: draft.options };
    case "analysis":
      return { ...base, type: "analysis" };
    case "text":
      return { ...base, type: "text" };
  }
}

function toKey(draft: DraftQuestion): AnswerKey {
  const explanation = filled("explanation", draft.explanation);
  switch (draft.type) {
    case "numeric":
      return { type: "numeric", value: parseNumber(draft.value)!, tolerance: parseNumber(draft.tolerance)!, ...explanation };
    case "choice":
      return { type: "choice", optionId: draft.correctId!, ...explanation };
    case "analysis":
      return { type: "analysis", requirement: draft.requirement!, ...explanation };
    case "text":
      return { type: "text", ...filled("rubric", draft.rubric), ...filled("sampleAnswer", draft.sampleAnswer) };
  }
}

/* ---------------------------------------------------------- new questions */

/** A fresh id for a section, question or option. Never reuses one, so old answers cannot attach to a new question. */
export function newLocalId(prefix: "s" | "q" | "o"): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return prefix + [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

const blankFields: Omit<DraftQuestion, "id" | "type"> = {
  prompt: "",
  points: "1",
  hint: "",
  value: "",
  tolerance: "",
  unit: "",
  decimals: "",
  options: [],
  correctId: null,
  requirement: null,
  explanation: "",
  rubric: "",
  sampleAnswer: "",
};

export function newQuestion(type: QuestionType): DraftQuestion {
  const base = { ...blankFields, id: newLocalId("q"), type };
  switch (type) {
    case "numeric":
      return { ...base, tolerance: "0.1", decimals: "1" };
    case "choice":
      return { ...base, options: [1, 2, 3].map(() => ({ id: newLocalId("o"), text: "" })) };
    default:
      return { ...base, points: "2" };
  }
}

export function newSection(): DraftSection {
  return { id: newLocalId("s"), title: "", body: "", questions: [] };
}

/* ---------------------------------------------------------------- editing */

export function updateQuestion(draft: Draft, id: string, change: Partial<DraftQuestion>): Draft {
  return draft.map((section) =>
    section.questions.some((question) => question.id === id)
      ? { ...section, questions: section.questions.map((question) => (question.id === id ? { ...question, ...change } : question)) }
      : section,
  );
}

/** Moves an item one place up (-1) or down (+1). Returns the same list at the ends. */
export function moveItem<T>(list: T[], index: number, step: -1 | 1): T[] {
  const target = index + step;
  if (index < 0 || target < 0 || target >= list.length) return list;
  const next = [...list];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

/** Moves a question to the end of another section. */
export function moveToSection(draft: Draft, id: string, sectionId: string): Draft {
  const question = draftQuestions(draft).find((item) => item.id === id);
  if (!question || !draft.some((section) => section.id === sectionId)) return draft;
  return draft.map((section) => {
    const rest = section.questions.filter((item) => item.id !== id);
    if (section.id === sectionId) return { ...section, questions: [...rest, question] };
    return rest.length === section.questions.length ? section : { ...section, questions: rest };
  });
}

export function draftQuestions(draft: Draft): DraftQuestion[] {
  return draft.flatMap((section) => section.questions);
}

/* ------------------------------------------------------------- validation */

export type IssueField = "prompt" | "points" | "value" | "tolerance" | "options" | "correct" | "requirement";
export type QuestionIssues = Partial<Record<IssueField, string>>;

/** Problems that would stop the server from saving, by question id. */
export function findIssues(draft: Draft): Record<string, QuestionIssues> {
  const all: Record<string, QuestionIssues> = {};
  for (const question of draftQuestions(draft)) {
    const issues = questionIssues(question);
    if (Object.keys(issues).length > 0) all[question.id] = issues;
  }
  return all;
}

function questionIssues(question: DraftQuestion): QuestionIssues {
  const issues: QuestionIssues = {};
  if (!question.prompt.trim()) issues.prompt = "Write the question.";
  const points = parseNumber(question.points);
  if (points === null) issues.points = "Enter a number.";
  else if (points < 0 || points > 1000) issues.points = "Use 0 to 1,000 points.";

  if (question.type === "numeric") {
    if (!question.value.trim()) issues.value = "Enter the correct number.";
    else if (parseNumber(question.value) === null) issues.value = "Enter a plain number, such as 45.3.";
    const tolerance = parseNumber(question.tolerance);
    if (tolerance === null) issues.tolerance = "Enter a number, or 0 for an exact match.";
    else if (tolerance < 0) issues.tolerance = "The tolerance cannot be negative.";
  }
  if (question.type === "choice") {
    if (question.options.length < 2) issues.options = "Add at least two options.";
    else if (question.options.some((option) => !option.text.trim())) issues.options = "Fill in every option, or remove the empty ones.";
    if (!question.options.some((option) => option.id === question.correctId)) issues.correct = "Mark the correct option.";
  }
  if (question.type === "analysis" && !question.requirement) issues.requirement = "Build the analysis a correct answer should have.";
  return issues;
}

/**
 * A warning when a student who rounds the correct value as asked would be marked wrong,
 * e.g. value 45.27, one decimal asked for, tolerance 0.01.
 */
export function roundingTrap(question: DraftQuestion): string | null {
  const value = parseNumber(question.value);
  const tolerance = parseNumber(question.tolerance);
  if (question.type !== "numeric" || !question.decimals || value === null || tolerance === null) return null;
  const decimals = Number(question.decimals);
  const rounded = Number(value.toFixed(decimals));
  if (Math.abs(rounded - value) <= tolerance + 1e-9 * Math.max(1, Math.abs(value))) return null;
  return `A student who rounds correctly would answer ${rounded.toFixed(decimals)}, which this tolerance marks wrong. Use a larger tolerance or ask for more decimals.`;
}

/** Finds the question a server message is about: "Question 3 has no answer key." */
export function questionInMessage(message: string, payload: Payload): string | null {
  const number = Number(/^Question (\d+)\b/.exec(message)?.[1]);
  return payload.content.sections.flatMap((section) => section.questions)[number - 1]?.id ?? null;
}

/* ------------------------------------------------------- analysis answers */

/**
 * What we know about the analysis behind a key beyond what the key itself checks. A saved key does not say how the
 * weights and filters were set unless it checks them, so they stay undefined until the instructor builds it again.
 */
export interface KnownAnalysis {
  dataset: string;
  spec?: AnalysisSpec;
  weighted?: boolean;
  filters?: Filter[];
}

/** The same key, with the weights and filters checked or not. A setting that is not known cannot be checked. */
export function withChecks(requirement: AnalysisRequirement, known: KnownAnalysis, checks: { weights: boolean; filters: boolean }): AnalysisRequirement {
  const next = { ...requirement };
  delete next.weighted;
  delete next.filters;
  if (checks.weights && known.weighted !== undefined) next.weighted = known.weighted;
  if (checks.filters && known.filters !== undefined) next.filters = known.filters;
  return next;
}

/** An analysis that meets a stored key, to reopen the workspace with. */
export function specFromKey(requirement: AnalysisRequirement, known: KnownAnalysis, dataset: Dataset): AnalysisSpec {
  if (known.spec) return known.spec;
  const { kind, variables, predictors, model } = requirement;
  return {
    kind,
    dataset: dataset.id,
    weighted: known.weighted ?? true,
    ...variables,
    ...(known.filters?.length ? { filters: known.filters } : {}),
    ...(kind === "regression"
      ? { model: model ?? "ols", predictors: (predictors ?? []).map((name) => defaultPredictor(dataset.variable(name))) }
      : {}),
  } as AnalysisSpec;
}

/** Every variable a key names. */
export function requirementVariables(requirement: AnalysisRequirement): string[] {
  return [
    ...Object.values(requirement.variables).filter((name) => name !== undefined),
    ...(requirement.predictors ?? []),
    ...(requirement.filters ?? []).map((filter) => filter.variable),
  ];
}

/* ------------------------------------------------------ effect on grades */

export interface GradingChange {
  /** "Question 2" as numbered now, or "Question 2 (deleted)" as numbered before. */
  label: string;
  effect: string;
}

/** What saving would change about grades that students already have, in words. Wording changes are left out. */
export function gradingChanges(before: Payload, after: Payload): GradingChange[] {
  const old = before.content.sections.flatMap((section) => section.questions);
  const now = after.content.sections.flatMap((section) => section.questions);
  const changes: GradingChange[] = [];
  now.forEach((question, i) => {
    const label = `Question ${i + 1}`;
    const previous = old.find((item) => item.id === question.id);
    if (!previous) {
      changes.push({ label: `${label} (new)`, effect: "Everyone who has already submitted gets 0 for it, because they could not answer it." });
      return;
    }
    if (previous.points !== question.points) {
      const lowered = question.points < previous.points ? " Scores you gave by hand above the new maximum are lowered to it." : "";
      changes.push({ label, effect: `Worth ${formatNumber(question.points)} instead of ${formatNumber(previous.points)} points.${lowered}` });
    }
    const effect = keyChange(before.keys[question.id], after.keys[question.id]);
    if (effect) changes.push({ label, effect });
  });
  old.forEach((question, i) => {
    if (now.some((item) => item.id === question.id)) return;
    changes.push({
      label: `Question ${i + 1} (deleted)`,
      effect: "Its points no longer count, and any score or comment you gave on it is lost.",
    });
  });
  return changes;
}

function keyChange(before: AnswerKey | undefined, after: AnswerKey): string | null {
  if (!before || before.type !== after.type) return "It has a new answer key.";
  if (before.type === "numeric" && after.type === "numeric") {
    if (before.value === after.value && before.tolerance === after.tolerance) return null;
    return `The correct answer is ${describeNumericKey(after)} instead of ${describeNumericKey(before)}.`;
  }
  if (before.type === "choice" && after.type === "choice") {
    return before.optionId === after.optionId ? null : "A different option is correct.";
  }
  if (before.type === "analysis" && after.type === "analysis") {
    if (JSON.stringify(before.requirement) === JSON.stringify(after.requirement)) return null;
    return `The expected analysis has changed. Now: ${describeRequirement(after.requirement)}`;
  }
  return null;
}
