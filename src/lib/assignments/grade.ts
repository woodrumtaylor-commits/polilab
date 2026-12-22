/**
 * The grader, attempt and reveal rules, and the student-safe views of assignments and attempts.
 * Pure and deterministic: no database, no clock (callers pass `now`).
 */

import type { AnalysisKind, Filter } from "@/lib/stats/types";
import type {
  AnalysisRequirement,
  Answer,
  AnswerKey,
  AnswerKeys,
  Answers,
  AssignmentContent,
  AssignmentSettings,
  GradeResult,
  Question,
  QuestionResult,
} from "./types";

/* ---------------------------------------------------------------- helpers */

export function questionsOf(content: AssignmentContent): Question[] {
  return content.sections.flatMap((section) => section.questions);
}

export function maxScoreOf(content: AssignmentContent): number {
  return round(questionsOf(content).reduce((sum, question) => sum + question.points, 0));
}

/** 0-100, or null when there is nothing to earn. */
export function percentOf(score: number, maxScore: number): number | null {
  return maxScore > 0 ? (score / maxScore) * 100 : null;
}

/** Points earned so far: the instructor's score when set, else the automatic one. */
export function earnedPoints(result: QuestionResult): number {
  return result.manualScore ?? result.autoScore ?? 0;
}

/** True while a question still needs the instructor. */
export function isPending(result: QuestionResult): boolean {
  return result.autoScore === null && (result.manualScore === null || result.manualScore === undefined);
}

/** Removes floating-point dust from sums such as 0.1 + 0.2. */
function round(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

/** Own property only, so an id like "constructor" never resolves to something inherited. */
function own<T>(record: Record<string, T>, key: string): T | undefined {
  return Object.hasOwn(record, key) ? record[key] : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function totals(questions: Record<string, QuestionResult>): GradeResult {
  const results = Object.values(questions);
  return {
    questions,
    score: round(results.reduce((sum, result) => sum + earnedPoints(result), 0)),
    maxScore: round(results.reduce((sum, result) => sum + result.maxPoints, 0)),
    pendingManual: results.filter(isPending).length,
  };
}

/* ---------------------------------------------------------------- grading */

/** What a grading rule decides: the share of the points earned, and feedback that does not give the answer away. */
interface Verdict {
  share: 0 | 0.5 | 1;
  feedback?: string;
}

const NO_ANSWER = "No answer given.";

export function gradeSubmission(content: AssignmentContent, keys: AnswerKeys, answers: Answers): GradeResult {
  const questions: Record<string, QuestionResult> = {};
  for (const question of questionsOf(content)) {
    questions[question.id] = gradeQuestion(question, own(keys, question.id), own(answers, question.id));
  }
  return totals(questions);
}

function gradeQuestion(question: Question, key: AnswerKey | undefined, answer: Answer | undefined): QuestionResult {
  const base = { questionId: question.id, maxPoints: question.points };
  // The type is decided by the question; an answer of another type counts as no answer.
  const given: unknown = isRecord(answer) && answer.type === question.type ? answer : undefined;
  const verdict = judge(question, key, given as Answer | undefined);
  if (verdict === "manual") return { ...base, autoScore: null, correct: null };
  return {
    ...base,
    autoScore: round(verdict.share * question.points),
    correct: verdict.share === 1,
    ...(verdict.feedback ? { feedback: verdict.feedback } : {}),
  };
}

function judge(question: Question, key: AnswerKey | undefined, answer: Answer | undefined): Verdict | "manual" {
  if (isBlank(answer)) return { share: 0, feedback: NO_ANSWER };
  if (question.type === "text") return "manual";
  // Validation prevents a missing or mismatched key; if one slips through, a person decides, not a wrong zero.
  if (!key || key.type !== question.type) return "manual";
  if (key.type === "numeric" && answer.type === "numeric") return judgeNumeric(answer.value as number, key);
  if (key.type === "choice" && answer.type === "choice") return { share: answer.optionId === key.optionId ? 1 : 0 };
  if (key.type === "analysis" && answer.type === "analysis") return judgeAnalysis(answer.spec, key.requirement);
  return "manual";
}

/** True when nothing usable was answered. Also guards against malformed stored values. */
function isBlank(answer: Answer | undefined): answer is undefined {
  if (!answer) return true;
  switch (answer.type) {
    case "numeric":
      return typeof answer.value !== "number" || !Number.isFinite(answer.value);
    case "choice":
      return typeof answer.optionId !== "string" || answer.optionId === "";
    case "analysis":
      return !isRecord(answer.spec);
    case "text":
      return typeof answer.text !== "string" || answer.text.trim() === "";
    default:
      return true;
  }
}

function judgeNumeric(answer: number, key: { value: number; tolerance: number }): Verdict {
  const { value, tolerance } = key;
  // |45.4 - 45.3| is a hair over 0.1 in binary; allow for that and nothing more.
  const within = (x: number, limit: number) =>
    Math.abs(x - value) <= limit + 1e-9 * Math.max(Math.abs(x), Math.abs(value), limit);

  if (within(answer, tolerance)) return { share: 1 };
  if (tolerance > 0 && within(answer, tolerance * 5)) return { share: 0, feedback: "Close: check your rounding." };
  if (value !== 0 && answer !== 0) {
    // Students often round before converting, so allow 2% here. This only chooses a hint, never points.
    const loose = Math.max(tolerance, Math.abs(value) * 0.02);
    if (within(answer * 100, loose) || within(answer / 100, loose)) {
      return { share: 0, feedback: "Check whether the question asks for a percentage or a proportion." };
    }
    if (within(-answer, tolerance)) return { share: 0, feedback: "Check the sign (positive or negative) of your answer." };
  }
  return { share: 0 };
}

const KIND_NAMES: Record<AnalysisKind, string> = {
  describe: "a description of one variable",
  crosstab: "a crosstab",
  means: "a comparison of means",
  correlation: "a correlation",
  regression: "a regression",
};

function judgeAnalysis(rawSpec: unknown, requirement: AnalysisRequirement): Verdict {
  const spec = rawSpec as Record<string, unknown>;
  if (spec.kind !== requirement.kind) {
    const kind = typeof spec.kind === "string" ? own(KIND_NAMES as Record<string, string>, spec.kind) : undefined;
    return {
      share: 0,
      feedback: `${kind ? `You attached ${kind}. ` : ""}This question needs a different type of analysis.`,
    };
  }

  const problems: string[] = [];
  let swapped = false;

  const required = Object.entries(requirement.variables).filter(([, name]) => name !== undefined);
  const wrongRoles = required.filter(([role, name]) => spec[role] !== name).map(([role]) => role);
  if (wrongRoles.length > 0) {
    const { row, col, x, y } = requirement.variables;
    const onlyRolesWrong = (a: string, b: string) => wrongRoles.length === 2 && wrongRoles.includes(a) && wrongRoles.includes(b);
    if (requirement.kind === "crosstab" && onlyRolesWrong("row", "col") && spec.row === col && spec.col === row) {
      swapped = true;
      problems.push(
        "You have the right two variables, but the rows and columns are swapped. By convention the dependent variable goes in the rows and the independent variable in the columns.",
      );
    } else if (requirement.kind === "correlation" && onlyRolesWrong("x", "y") && spec.x === y && spec.y === x) {
      // A correlation is the same in either direction, so the order is not a mistake.
    } else {
      problems.push(
        wrongRoles.length === 1 && wrongRoles[0] === "control"
          ? "Check the control variable: it is missing or is not the one the question asks about."
          : "Check your variables: at least one is not the one the question asks about, or is in the wrong place.",
      );
    }
  }

  if (requirement.predictors) {
    const given = Array.isArray(spec.predictors)
      ? spec.predictors.map((predictor: unknown) => (isRecord(predictor) ? String(predictor.variable) : ""))
      : [];
    if (!sameSet(given, requirement.predictors)) {
      problems.push("Check your predictors: the list does not match the variables the question asks about.");
    }
  }

  if (requirement.model && spec.model !== requirement.model) {
    problems.push("Check the type of regression: think about whether the outcome is a scale or a yes/no variable.");
  }

  if (requirement.filters && !sameFilters(spec.filters, requirement.filters)) {
    problems.push("Check your filters: the analysis is not limited to the group of respondents the question asks about.");
  }

  let weightsWrong = false;
  if (requirement.weighted !== undefined && Boolean(spec.weighted) !== requirement.weighted) {
    weightsWrong = true;
    problems.push("Check the survey weights setting: it is not what the question asks for.");
  }

  if (problems.length === 0) return { share: 1 };
  const minor = problems.length === 1 && (swapped || weightsWrong);
  return { share: minor ? 0.5 : 0, feedback: problems.join(" ") };
}

function sameSet(a: string[], b: string[]): boolean {
  const setA = new Set(a);
  const setB = new Set(b);
  return setA.size === setB.size && [...setA].every((item) => setB.has(item));
}

function sameFilters(given: unknown, required: Filter[]): boolean {
  if (given !== undefined && given !== null && !Array.isArray(given)) return false;
  const canonical = (filters: unknown[]) =>
    filters
      .map((filter) => {
        const f = isRecord(filter) ? filter : {};
        const codes = Array.isArray(f.in) ? [...new Set(f.in.map(Number))].sort((x, y) => x - y) : null;
        return JSON.stringify([f.variable, codes, f.min ?? null, f.max ?? null]);
      })
      .sort()
      .join("\n");
  return canonical(given ?? []) === canonical(required);
}

/* --------------------------------------------------------- manual grading */

export interface ManualGrade {
  /** null removes the instructor's score, returning to the automatic one (or to "awaiting grading"). */
  manualScore: number | null;
  /** Omit to keep the current comment; "" removes it. */
  comment?: string;
}

/** Returns a new result with the instructor's score and comment, and totals recomputed. Throws RangeError on a bad score. */
export function applyManualGrade(result: GradeResult, questionId: string, grade: ManualGrade): GradeResult {
  const current = own(result.questions, questionId);
  if (!current) throw new RangeError("That question is not part of this submission.");
  const { manualScore } = grade;
  if (manualScore !== null && !(Number.isFinite(manualScore) && manualScore >= 0 && manualScore <= current.maxPoints)) {
    throw new RangeError(`The score must be between 0 and ${current.maxPoints}.`);
  }

  const next: QuestionResult = { ...current, manualScore };
  if (grade.comment !== undefined) {
    const comment = grade.comment.trim();
    if (comment) next.comment = comment;
    else delete next.comment;
  }
  if (isPending(next)) next.correct = null;
  // For a zero-point question the score says nothing about correctness, so the automatic verdict stands.
  else if (next.maxPoints > 0) next.correct = earnedPoints(next) >= next.maxPoints;
  else next.correct ??= true;
  return totals({ ...result.questions, [questionId]: next });
}

/**
 * Grades answers again after the questions or keys changed, keeping the instructor's scores and comments
 * for questions that still exist (a score above the new maximum is lowered to it).
 */
export function regradeSubmission(
  content: AssignmentContent,
  keys: AnswerKeys,
  answers: Answers,
  previous: GradeResult | null,
): GradeResult {
  let result = gradeSubmission(content, keys, answers);
  for (const old of Object.values(previous?.questions ?? {})) {
    const fresh = own(result.questions, old.questionId);
    const hasScore = old.manualScore !== null && old.manualScore !== undefined;
    if (!fresh || (!hasScore && !old.comment)) continue;
    result = applyManualGrade(result, old.questionId, {
      manualScore: hasScore ? Math.min(old.manualScore!, fresh.maxPoints) : null,
      comment: old.comment,
    });
  }
  return result;
}

/* --------------------------------------------------------------- attempts */

export interface AttemptScore {
  attempt: number;
  score: number;
  result: GradeResult;
}

/** Highest score wins; ties go to the latest attempt. */
export function bestAttempt<T extends { attempt: number; score: number | null }>(submitted: T[]): T | null {
  let best: T | null = null;
  for (const item of submitted) {
    const score = item.score ?? 0;
    const bestScore = best?.score ?? 0;
    if (!best || score > bestScore || (score === bestScore && item.attempt > best.attempt)) best = item;
  }
  return best;
}

/**
 * The attempts an instructor still needs to grade: the best attempt, plus any other whose ungraded
 * questions could lift it above the best. Attempts that can no longer matter are left out.
 */
export function attemptsNeedingGrading<T extends AttemptScore>(submitted: T[]): T[] {
  const best = bestAttempt(submitted);
  return submitted.filter((item) => {
    if (item.result.pendingManual === 0) return false;
    if (item === best) return true;
    const possible = Object.values(item.result.questions)
      .filter(isPending)
      .reduce((sum, question) => sum + question.maxPoints, item.score);
    return possible > (best?.score ?? 0);
  });
}

/* ---------------------------------------------------- due dates and reveal */

/** The settings that decide who may submit and who may see answers. */
export type AttemptRules = Pick<AssignmentSettings, "dueAt" | "maxAttempts" | "lockAfterDue" | "revealAnswers">;

export function isPastDue(rules: Pick<AttemptRules, "dueAt">, now: Date): boolean {
  return rules.dueAt !== null && now.getTime() > new Date(rules.dueAt).getTime();
}

function attemptsLeft(rules: AttemptRules, submittedCount: number): boolean {
  return rules.maxAttempts === null || submittedCount < rules.maxAttempts;
}

/**
 * May this student see correct answers and explanations right now?
 * Never before they have submitted at least once, because late work may still be accepted.
 *  - never:        no.
 *  - after_due:    once the due date has passed. Without a due date, once they have used every attempt.
 *  - after_submit: once they have used every attempt or the due date has passed. With unlimited attempts,
 *                  straight after submitting (practice: they can see the answers and try again until the due date).
 */
export function canRevealAnswers(rules: AttemptRules, submittedCount: number, now: Date): boolean {
  if (submittedCount < 1 || rules.revealAnswers === "never") return false;
  if (isPastDue(rules, now)) return true;
  const usedAll = !attemptsLeft(rules, submittedCount);
  if (rules.revealAnswers === "after_due") return rules.dueAt === null && usedAll;
  if (rules.revealAnswers === "after_submit") return usedAll || rules.maxAttempts === null;
  return false;
}

export type SubmitBlock = "locked" | "no_attempts_left" | "answers_released";

/**
 * Why a new submission is refused, or null when it is allowed.
 * After the due date, a student who has been shown the answers cannot submit again.
 */
export function submitBlock(rules: AttemptRules, submittedCount: number, now: Date): SubmitBlock | null {
  if (!attemptsLeft(rules, submittedCount)) return "no_attempts_left";
  if (!isPastDue(rules, now)) return null;
  if (rules.lockAfterDue) return "locked";
  return canRevealAnswers(rules, submittedCount, now) ? "answers_released" : null;
}

export const SUBMIT_BLOCK_MESSAGES: Record<SubmitBlock, string> = {
  locked: "The due date has passed and this assignment no longer accepts work.",
  no_attempts_left: "You have used all of your attempts.",
  answers_released: "The due date has passed and the answers have been released, so you cannot submit again.",
};

/* ----------------------------------------------------- student-safe views */

/** Copies only the fields students may see, so anything unexpected stored with a question stays on the server. */
export function studentContent(content: AssignmentContent): AssignmentContent {
  return {
    sections: content.sections.map((section) => ({
      id: section.id,
      title: section.title,
      ...(section.body !== undefined ? { body: section.body } : {}),
      questions: section.questions.map(studentQuestion),
    })),
  };
}

function studentQuestion(question: Question): Question {
  const base = {
    id: question.id,
    prompt: question.prompt,
    points: question.points,
    ...(question.hint !== undefined ? { hint: question.hint } : {}),
  };
  switch (question.type) {
    case "numeric":
      return {
        ...base,
        type: "numeric",
        ...(question.unit !== undefined ? { unit: question.unit } : {}),
        ...(question.decimals !== undefined ? { decimals: question.decimals } : {}),
      };
    case "choice":
      return { ...base, type: "choice", options: question.options.map(({ id, text }) => ({ id, text })) };
    case "analysis":
      return { ...base, type: "analysis" };
    case "text":
      return { ...base, type: "text" };
  }
}

/** A correct answer as shown to students once revealed. Never includes the instructor's rubric. */
export type RevealedAnswer =
  | { type: "numeric"; value: number; tolerance: number; explanation?: string }
  | { type: "choice"; optionId: string; explanation?: string }
  | { type: "analysis"; requirement: AnalysisRequirement; explanation?: string }
  | { type: "text"; sampleAnswer?: string };

function revealKey(key: AnswerKey): RevealedAnswer {
  const explanation = "explanation" in key && key.explanation !== undefined ? { explanation: key.explanation } : {};
  switch (key.type) {
    case "numeric":
      return { type: "numeric", value: key.value, tolerance: key.tolerance, ...explanation };
    case "choice":
      return { type: "choice", optionId: key.optionId, ...explanation };
    case "analysis":
      return { type: "analysis", requirement: key.requirement, ...explanation };
    case "text":
      return { type: "text", ...(key.sampleAnswer !== undefined ? { sampleAnswer: key.sampleAnswer } : {}) };
  }
}

export interface StudentQuestionResult {
  questionId: string;
  maxPoints: number;
  /** null while waiting for the instructor. */
  score: number | null;
  correct: boolean | null;
  feedback?: string;
  comment?: string;
}

/** One submitted attempt as its student sees it. */
export interface StudentAttemptView {
  attempt: number;
  submittedAt: string | null;
  late: boolean;
  score: number;
  maxScore: number;
  pendingManual: number;
  answers: Answers;
  /** Keyed by question id. */
  questions: Record<string, StudentQuestionResult>;
  /** Correct answers keyed by question id, or null while they may not be shown. */
  revealed: Record<string, RevealedAnswer> | null;
}

export function studentAttempt(
  content: AssignmentContent,
  keys: AnswerKeys,
  submission: { attempt: number; submittedAt: Date | null; late: boolean; answers: Answers; result: GradeResult },
  reveal: boolean,
): StudentAttemptView {
  const { result } = submission;
  const questions: Record<string, StudentQuestionResult> = {};
  const revealed: Record<string, RevealedAnswer> = {};
  for (const { id } of questionsOf(content)) {
    const graded = own(result.questions, id);
    if (graded) {
      questions[id] = {
        questionId: id,
        maxPoints: graded.maxPoints,
        score: isPending(graded) ? null : earnedPoints(graded),
        correct: graded.correct,
        ...(graded.feedback ? { feedback: graded.feedback } : {}),
        ...(graded.comment ? { comment: graded.comment } : {}),
      };
    }
    const key = own(keys, id);
    if (reveal && key) revealed[id] = revealKey(key);
  }
  return {
    attempt: submission.attempt,
    submittedAt: submission.submittedAt?.toISOString() ?? null,
    late: submission.late,
    score: result.score,
    maxScore: result.maxScore,
    pendingManual: result.pendingManual,
    answers: submission.answers,
    questions,
    revealed: reveal ? revealed : null,
  };
}
