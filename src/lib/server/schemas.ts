import "server-only";
import { z } from "zod";
import type { AnswerKeys, Answers, AssignmentContent, AssignmentSettings } from "@/lib/assignments/types";
import { questionsOf } from "@/lib/assignments/grade";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "@/lib/auth/password";
import { datasetSummary, DATASETS } from "@/lib/data/registry";
import type { AnalysisKind, AnalysisSpec } from "@/lib/stats/types";
import { AppError } from "./errors";

/** Parses untrusted input, turning the first problem into a message for the user. */
export function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const parsed = schema.safeParse(input);
  if (parsed.success) return parsed.data;
  throw new AppError("invalid", describeIssue(parsed.error));
}

function describeIssue(error: z.ZodError): string {
  const issue = error.issues[0];
  if (!issue) return "Something in this form is not valid.";
  // Our own messages are full sentences; zod's defaults need to say where the problem is.
  if (/[.!?]$/.test(issue.message)) return issue.message;
  const where = issue.path.map(String).join(" > ");
  return where ? `${issue.message} (${where}).` : `${issue.message}.`;
}

/* --------------------------------------------------------------- accounts */

export const idSchema = z.string().min(1).max(100);

export const nameSchema = z
  .string("Enter your name.")
  .trim()
  .min(1, "Enter your name.")
  .max(100, "Names can be at most 100 characters.")
  .regex(/^[^\p{Cc}]*$/u, "Names cannot contain line breaks or control characters.");

export const emailSchema = z
  .string("Enter your email address.")
  .trim()
  .toLowerCase()
  .max(254, "That email address is too long.")
  .pipe(z.email("Enter a valid email address."));

export const newPasswordSchema = z
  .string("Enter a password.")
  .min(MIN_PASSWORD_LENGTH, `Use a password of at least ${MIN_PASSWORD_LENGTH} characters.`)
  .max(MAX_PASSWORD_LENGTH, `Passwords can be at most ${MAX_PASSWORD_LENGTH} characters.`);

/* ---------------------------------------------------------------- courses */

/** Test-fixture datasets are refused in production. */
export const datasetIdSchema = z
  .string()
  .refine((id) => datasetSummary(id) !== undefined, "Choose one of the available datasets.")
  .refine(
    (id) => process.env.NODE_ENV !== "production" || !DATASETS.find((dataset) => dataset.id === id)?.devOnly,
    "Choose one of the available datasets.",
  );

export const courseTitleSchema = z.string().trim().min(1, "Enter a course title.").max(200, "Course titles can be at most 200 characters.");
export const courseTermSchema = z.string().trim().max(60, "Terms can be at most 60 characters.");

/* --------------------------------------------------------------- analyses */

const variableName = z.string().min(1).max(100);
const code = z.number();

export const filterSchema = z.object({
  variable: variableName,
  in: z.array(code).max(500).optional(),
  min: code.optional(),
  max: code.optional(),
});

const specBase = {
  dataset: z.string().min(1).max(100),
  weighted: z.boolean(),
  filters: z.array(filterSchema).max(50).optional(),
};

export const analysisSpecSchema: z.ZodType<AnalysisSpec> = z.discriminatedUnion("kind", [
  z.object({ ...specBase, kind: z.literal("describe"), variable: variableName }),
  z.object({ ...specBase, kind: z.literal("crosstab"), row: variableName, col: variableName, control: variableName.optional() }),
  z.object({ ...specBase, kind: z.literal("means"), outcome: variableName, group: variableName, control: variableName.optional() }),
  z.object({ ...specBase, kind: z.literal("correlation"), x: variableName, y: variableName }),
  z.object({
    ...specBase,
    kind: z.literal("regression"),
    model: z.enum(["ols", "logit"]),
    outcome: variableName,
    event: z.array(code).max(500).optional(),
    predictors: z
      .array(z.object({ variable: variableName, as: z.enum(["numeric", "categorical"]), reference: code.optional() }))
      .max(50),
  }),
]);

/* --------------------------------------------------- questions and keys */

/** Ids become object keys, so they start with a letter or digit (which rules out "__proto__"). */
const localId = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/, "Ids may only contain letters, digits, hyphens and underscores.");
const markdown = z.string().max(20_000, "That text is too long (20,000 characters at most).");

const questionBase = {
  id: localId,
  prompt: markdown.refine((text) => text.trim() !== "", "Every question needs a prompt."),
  points: z.number("Points must be a number.").min(0, "Points cannot be negative.").max(1000, "Points can be at most 1000."),
  hint: markdown.optional(),
};

const questionSchema = z.discriminatedUnion("type", [
  z.object({ ...questionBase, type: z.literal("numeric"), unit: z.string().max(40).optional(), decimals: z.int().min(0).max(10).optional() }),
  z.object({
    ...questionBase,
    type: z.literal("choice"),
    options: z
      .array(z.object({ id: localId, text: z.string().max(2000).refine((text) => text.trim() !== "", "Every option needs some text.") }))
      .min(2, "A multiple-choice question needs at least two options.")
      .max(26, "A multiple-choice question can have at most 26 options."),
  }),
  z.object({ ...questionBase, type: z.literal("analysis") }),
  z.object({ ...questionBase, type: z.literal("text") }),
]);

export const contentSchema: z.ZodType<AssignmentContent> = z.object({
  sections: z
    .array(z.object({ id: localId, title: z.string().max(300), body: markdown.optional(), questions: z.array(questionSchema).max(200) }))
    .max(50),
});

const ROLES: Record<AnalysisKind, string[]> = {
  describe: ["variable"],
  crosstab: ["row", "col", "control"],
  means: ["outcome", "group", "control"],
  correlation: ["x", "y"],
  regression: ["outcome"],
};

const requirementSchema = z
  .object({
    kind: z.enum(["describe", "crosstab", "means", "correlation", "regression"]),
    variables: z.strictObject({
      variable: variableName.optional(),
      row: variableName.optional(),
      col: variableName.optional(),
      control: variableName.optional(),
      outcome: variableName.optional(),
      group: variableName.optional(),
      x: variableName.optional(),
      y: variableName.optional(),
    }),
    predictors: z.array(variableName).max(50).optional(),
    model: z.enum(["ols", "logit"]).optional(),
    weighted: z.boolean().optional(),
    filters: z.array(filterSchema).max(50).optional(),
  })
  .superRefine((requirement, ctx) => {
    for (const [role, name] of Object.entries(requirement.variables)) {
      if (name !== undefined && !ROLES[requirement.kind].includes(role)) {
        ctx.addIssue({ code: "custom", message: `A ${requirement.kind} analysis has no "${role}" variable.` });
      }
    }
    if (requirement.kind !== "regression" && (requirement.predictors || requirement.model)) {
      ctx.addIssue({ code: "custom", message: "Only a regression can require predictors or a model type." });
    }
  });

const explanation = markdown.optional();

const keySchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("numeric"),
    value: z.number("Enter the correct number."),
    tolerance: z.number("Enter a tolerance (0 for an exact match).").min(0, "The tolerance cannot be negative."),
    explanation,
  }),
  z.object({ type: z.literal("choice"), optionId: localId, explanation }),
  z.object({ type: z.literal("analysis"), requirement: requirementSchema, explanation }),
  z.object({ type: z.literal("text"), rubric: markdown.optional(), sampleAnswer: markdown.optional() }),
]);

const keysSchema: z.ZodType<AnswerKeys> = z.record(localId, keySchema);

function firstDuplicate(ids: string[]): string | undefined {
  return ids.find((id, i) => ids.indexOf(id) !== i);
}

/**
 * Checks questions and keys separately and against each other. Unknown properties are dropped,
 * so nothing unexpected can hide in the content that students receive.
 */
export function parseContentAndKeys(rawContent: unknown, rawKeys: unknown): { content: AssignmentContent; keys: AnswerKeys } {
  const content = parse(contentSchema, rawContent);
  const keys = parse(keysSchema, rawKeys);
  const questions = questionsOf(content);
  const fail = (message: string): never => {
    throw new AppError("invalid", message);
  };

  const section = firstDuplicate(content.sections.map((s) => s.id));
  if (section) fail(`Two sections share the id "${section}".`);
  const duplicate = firstDuplicate(questions.map((q) => q.id));
  if (duplicate) fail(`Two questions share the id "${duplicate}".`);

  questions.forEach((question, i) => {
    const label = `Question ${i + 1}`;
    const key = Object.hasOwn(keys, question.id) ? keys[question.id] : undefined;
    if (!key) return fail(`${label} has no answer key.`);
    if (key.type !== question.type) return fail(`${label} is a ${question.type} question but its key is for a ${key.type} question.`);
    if (question.type === "choice" && key.type === "choice") {
      const option = firstDuplicate(question.options.map((o) => o.id));
      if (option) fail(`${label} has two options with the id "${option}".`);
      if (!question.options.some((o) => o.id === key.optionId)) fail(`${label}: choose which option is correct.`);
    }
  });
  const orphan = Object.keys(keys).find((id) => !questions.some((q) => q.id === id));
  if (orphan) fail(`There is an answer key for "${orphan}", but no such question.`);
  return { content, keys };
}

export const settingsSchema: z.ZodType<AssignmentSettings> = z.object({
  title: z.string().trim().min(1, "Enter a title.").max(200, "Titles can be at most 200 characters."),
  description: markdown,
  dueAt: z.iso.datetime({ offset: true, error: "Enter a valid due date." }).nullable(),
  maxAttempts: z.int("Enter a whole number of attempts.").min(1, "Allow at least one attempt.").max(100, "Allow at most 100 attempts.").nullable(),
  lockAfterDue: z.boolean(),
  revealAnswers: z.enum(["after_due", "after_submit", "never"]),
  showReadings: z.boolean(),
});

/* ---------------------------------------------------------------- answers */

const answersSchema: z.ZodType<Answers> = z.record(
  z.string().max(100),
  z.discriminatedUnion("type", [
    z.object({ type: z.literal("numeric"), value: z.number("Enter a number.").nullable() }),
    z.object({ type: z.literal("choice"), optionId: z.string().max(100).nullable() }),
    z.object({ type: z.literal("analysis"), spec: analysisSpecSchema.nullable() }),
    z.object({ type: z.literal("text"), text: z.string().max(20_000, "Answers can be at most 20,000 characters.") }),
  ]),
);

/** Validates answers and keeps only those that belong to a question of the same type in this assignment. */
export function parseAnswers(content: AssignmentContent, raw: unknown): Answers {
  const parsed = parse(answersSchema, raw);
  const kept: Answers = {};
  for (const question of questionsOf(content)) {
    const answer = Object.hasOwn(parsed, question.id) ? parsed[question.id] : undefined;
    if (!answer || answer.type !== question.type) continue;
    if (question.type === "choice" && answer.type === "choice" && !question.options.some((o) => o.id === answer.optionId)) continue;
    kept[question.id] = answer;
  }
  return kept;
}
