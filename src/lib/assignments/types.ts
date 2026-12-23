/**
 * Assignment contract: questions, answer keys, student answers and grading results.
 *
 * Student-safe types (AssignmentContent, Question, Answer) never contain keys.
 * AnswerKeys is server-only: it must never be sent to a student's browser before the
 * assignment's reveal policy allows it.
 */

import type { AnalysisKind, AnalysisSpec, Filter } from "@/lib/stats/types";

/* -------------------------------------------------------------- questions */

interface QuestionBase {
  /** Unique within the assignment. */
  id: string;
  /** Markdown. */
  prompt: string;
  points: number;
  /** Optional nudge shown on request. Markdown. */
  hint?: string;
}

/** A number the student reads off an analysis, e.g. a percentage or a mean. */
export interface NumericQuestion extends QuestionBase {
  type: "numeric";
  /** Shown after the input, e.g. "%" or "points". */
  unit?: string;
  /** Suggested rounding, e.g. 1 for "to one decimal place". */
  decimals?: number;
}

export interface ChoiceQuestion extends QuestionBase {
  type: "choice";
  options: { id: string; text: string }[];
}

/** The student runs an analysis in the workspace and attaches it. Graded on the analysis set-up. */
export interface AnalysisQuestion extends QuestionBase {
  type: "analysis";
}

/** A short written answer. Graded by the instructor. */
export interface TextQuestion extends QuestionBase {
  type: "text";
}

export type Question = NumericQuestion | ChoiceQuestion | AnalysisQuestion | TextQuestion;
export type QuestionType = Question["type"];

export interface AssignmentSection {
  id: string;
  title: string;
  /** Instructional text shown above the questions. Markdown. */
  body?: string;
  questions: Question[];
}

/** Everything a student sees. Contains no answers. */
export interface AssignmentContent {
  sections: AssignmentSection[];
}

/* ------------------------------------------------------------------- keys */

/** What an attached analysis must look like to earn credit. Only the listed properties are checked. */
export interface AnalysisRequirement {
  kind: AnalysisKind;
  /** Required variable per role: describe {variable}; crosstab {row, col, control?}; means {outcome, group, control?}; correlation {x, y}; regression {outcome}. */
  variables: Partial<Record<"variable" | "row" | "col" | "control" | "outcome" | "group" | "x" | "y", string>>;
  /** Regression: the exact set of predictor variables (order does not matter). */
  predictors?: string[];
  /** Regression: required model type. */
  model?: "ols" | "logit";
  /** If set, the weights setting must match. */
  weighted?: boolean;
  /** If set, the filters must match exactly (order does not matter). */
  filters?: Filter[];
}

export type AnswerKey =
  | {
      type: "numeric";
      value: number;
      /** Absolute tolerance: |answer - value| <= tolerance earns full credit. */
      tolerance: number;
      /** Shown with the correct answer once answers are revealed. Markdown. */
      explanation?: string;
    }
  | { type: "choice"; optionId: string; explanation?: string }
  | { type: "analysis"; requirement: AnalysisRequirement; explanation?: string }
  | {
      type: "text";
      /** What a good answer contains; shown to the instructor while grading. Markdown. */
      rubric?: string;
      /** Shown to students once answers are revealed. Markdown. */
      sampleAnswer?: string;
    };

/** Keyed by question id. Server-only. */
export type AnswerKeys = Record<string, AnswerKey>;

/* ---------------------------------------------------------------- answers */

export type Answer =
  | { type: "numeric"; value: number | null }
  | { type: "choice"; optionId: string | null }
  | { type: "analysis"; spec: AnalysisSpec | null }
  | { type: "text"; text: string };

/** Keyed by question id. */
export type Answers = Record<string, Answer>;

/* ---------------------------------------------------------------- grading */

export interface QuestionResult {
  questionId: string;
  maxPoints: number;
  /** Points from automatic grading; null for questions that need the instructor (text). */
  autoScore: number | null;
  /** Points set by the instructor; overrides autoScore when not null/undefined. */
  manualScore?: number | null;
  /** true / false for auto-graded questions; null while awaiting manual grading. */
  correct: boolean | null;
  /** Automatic feedback that does not give the answer away, e.g. "You swapped the row and column variables." */
  feedback?: string;
  /** Instructor's comment. */
  comment?: string;
}

export interface GradeResult {
  /** Keyed by question id. */
  questions: Record<string, QuestionResult>;
  /** Sum of earned points (manualScore ?? autoScore ?? 0). */
  score: number;
  maxScore: number;
  /** Number of questions still waiting for the instructor. */
  pendingManual: number;
}

/* --------------------------------------------------------------- settings */

/** When students may see correct answers and explanations. */
export type RevealPolicy = "after_due" | "after_submit" | "never";

export interface AssignmentSettings {
  title: string;
  /** Markdown shown at the top of the assignment. */
  description: string;
  /** ISO timestamp or null for no due date. */
  dueAt: string | null;
  /** null = unlimited. The best attempt counts. */
  maxAttempts: number | null;
  /** Refuse new submissions after the due date. When false, late work is accepted and flagged. */
  lockAfterDue: boolean;
  revealAnswers: RevealPolicy;
  /**
   * Show the plain-English reading of each result ("What this shows") while students work on the assignment.
   * Off for new assignments: the reading can answer a question that asks for an interpretation.
   */
  showReadings: boolean;
}

/* --------------------------------------------------------- lab templates */

/** A ready-made lab from the built-in library. Server-only (it carries keys). */
export interface LabTemplate {
  id: string;
  /** Position in the suggested course sequence, starting at 1. */
  order: number;
  title: string;
  /** One or two sentences for the library listing. */
  summary: string;
  objectives: string[];
  /** Syllabus topics, e.g. ["Crosstabs", "Chi-square"]. */
  topics: string[];
  estimatedMinutes: number;
  /** Dataset id the lab uses. */
  dataset: string;
  /** Default description shown at the top of the assignment. Markdown. */
  description: string;
  /** Set when the lab's own text sends students to the reading: an assignment made from it starts with readings shown. */
  showReadings?: boolean;
  content: AssignmentContent;
  keys: AnswerKeys;
}

/** Safe-to-list summary of a lab template (no content, no keys). */
export type LabTemplateSummary = Omit<LabTemplate, "content" | "keys"> & {
  questionCount: number;
  totalPoints: number;
};
