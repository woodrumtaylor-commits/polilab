import "server-only";
import { and, asc, eq, max, notExists } from "drizzle-orm";
import { maxScoreOf, questionsOf, regradeSubmission } from "@/lib/assignments/grade";
import type { AnswerKeys, AssignmentContent, AssignmentSettings } from "@/lib/assignments/types";
import type { DB } from "@/lib/db/client";
import { assignments, enrollments, submissions, type Assignment, type Course } from "@/lib/db/schema";
import { getLabTemplate } from "@/lib/labs";
import { ownAssignment, ownCourse, type Actor } from "./access";
import { AppError, notFoundError } from "./errors";
import { newId } from "./ids";
import { datasetIdSchema, parse, parseContentAndKeys, settingsSchema } from "./schemas";
import { attemptPercent, groupWork, loadSubmitted, mean } from "./scores";

export function settingsOf(assignment: Assignment): AssignmentSettings {
  return {
    title: assignment.title,
    description: assignment.description,
    dueAt: assignment.dueAt?.toISOString() ?? null,
    maxAttempts: assignment.maxAttempts,
    lockAfterDue: assignment.lockAfterDue,
    revealAnswers: assignment.revealAnswers,
    showReadings: assignment.showReadings,
  };
}

async function insertAssignment(
  db: DB,
  course: Course,
  values: Pick<Assignment, "templateId" | "datasetId" | "title" | "description" | "content" | "keys"> & Partial<Pick<Assignment, "showReadings">>,
  now: Date,
): Promise<{ id: string }> {
  const [last] = await db.select({ position: max(assignments.position) }).from(assignments).where(eq(assignments.courseId, course.id));
  const id = newId();
  await db.insert(assignments).values({
    id,
    courseId: course.id,
    status: "draft",
    position: (last?.position ?? -1) + 1,
    maxAttempts: DEFAULT_SETTINGS.maxAttempts,
    lockAfterDue: DEFAULT_SETTINGS.lockAfterDue,
    revealAnswers: DEFAULT_SETTINGS.revealAnswers,
    showReadings: DEFAULT_SETTINGS.showReadings,
    createdAt: now,
    updatedAt: now,
    ...values,
  });
  return { id };
}

/** Copies a lab from the library into the course as a draft. Later edits do not affect the library. */
export async function createAssignmentFromTemplate(
  db: DB,
  actor: Actor,
  courseId: string,
  templateId: string,
  now = new Date(),
): Promise<{ id: string }> {
  const course = await ownCourse(db, actor, courseId);
  const template = getLabTemplate(templateId);
  if (!template) throw notFoundError("lab");
  const { content, keys } = parseContentAndKeys(template.content, template.keys);
  const datasetId = parse(datasetIdSchema, template.dataset);
  return insertAssignment(
    db,
    course,
    {
      templateId: template.id,
      datasetId,
      title: template.title,
      description: template.description,
      content,
      keys,
      // A lab whose text sends students to the reading starts with it shown.
      showReadings: template.showReadings ?? DEFAULT_SETTINGS.showReadings,
    },
    now,
  );
}

export async function createBlankAssignment(
  db: DB,
  actor: Actor,
  courseId: string,
  input: { title?: unknown } = {},
  now = new Date(),
): Promise<{ id: string }> {
  const course = await ownCourse(db, actor, courseId);
  const title = parse(settingsSchema, { ...DEFAULT_SETTINGS, title: input.title ?? DEFAULT_SETTINGS.title }).title;
  return insertAssignment(
    db,
    course,
    {
      templateId: null,
      datasetId: course.datasetId,
      title,
      description: "",
      content: { sections: [{ id: "s1", title: "Questions", questions: [] }] },
      keys: {},
    },
    now,
  );
}

/**
 * What a new assignment starts with. Three attempts with answers shown after the due date means students always
 * get to see the explanations: after the due date, or, when there is none, once their attempts are used.
 * The plain-English reading starts hidden, so that saying what a result shows stays the student's work.
 */
const DEFAULT_SETTINGS: AssignmentSettings = {
  title: "Untitled assignment",
  description: "",
  dueAt: null,
  maxAttempts: 3,
  lockAfterDue: false,
  revealAnswers: "after_due",
  showReadings: false,
};

/**
 * Every change to an assignment moves `updatedAt` forward. Submitting checks that it has not moved since the
 * answers were graded, so work is never recorded against questions, keys or a due date that just changed.
 */
function nextVersion(assignment: Assignment, now: Date): Date {
  return new Date(Math.max(now.getTime(), assignment.updatedAt.getTime() + 1));
}

export async function updateAssignmentSettings(
  db: DB,
  actor: Actor,
  assignmentId: string,
  input: unknown,
  now = new Date(),
): Promise<AssignmentSettings> {
  const { assignment } = await ownAssignment(db, actor, assignmentId);
  const settings = parse(settingsSchema, input);
  await db
    .update(assignments)
    .set({ ...settings, dueAt: settings.dueAt ? new Date(settings.dueAt) : null, updatedAt: nextVersion(assignment, now) })
    .where(eq(assignments.id, assignment.id));
  return settings;
}

/**
 * Changes the dataset the assignment is about. Answer keys only fit the dataset they were written for, so this is
 * possible only for a draft on which no student has started work; the instructor must then check the keys.
 */
export async function setAssignmentDataset(db: DB, actor: Actor, assignmentId: string, datasetId: unknown, now = new Date()): Promise<void> {
  const { assignment } = await ownAssignment(db, actor, assignmentId);
  const checked = parse(datasetIdSchema, datasetId);
  const updated = await db
    .update(assignments)
    .set({ datasetId: checked, updatedAt: nextVersion(assignment, now) })
    .where(
      and(
        eq(assignments.id, assignment.id),
        eq(assignments.status, "draft"),
        notExists(db.select({ id: submissions.id }).from(submissions).where(eq(submissions.assignmentId, assignment.id))),
      ),
    )
    .returning({ id: assignments.id });
  if (updated.length === 0) {
    throw new AppError("conflict", "The dataset can only be changed while the assignment is a draft that no student has started.");
  }
}

/**
 * Replaces the questions and keys together, then grades every submitted attempt again so that a corrected key
 * reaches students who already submitted. Scores and comments the instructor set by hand are kept.
 */
export async function updateAssignmentContent(
  db: DB,
  actor: Actor,
  assignmentId: string,
  input: { content: unknown; keys: unknown },
  now = new Date(),
): Promise<{ regraded: number }> {
  const { assignment } = await ownAssignment(db, actor, assignmentId);
  const { content, keys } = parseContentAndKeys(input.content, input.keys);
  if (assignment.status === "published" && questionsOf(content).length === 0) {
    throw new AppError("invalid", "A published assignment needs at least one question. Unpublish it first to empty it.");
  }
  const update = db
    .update(assignments)
    .set({ content, keys, updatedAt: nextVersion(assignment, now) })
    .where(eq(assignments.id, assignment.id));
  const first = await regradeStatements(db, assignment.id, content, keys);
  await db.batch([update, ...first]);
  // Catches work submitted, or graded by hand, between reading the submissions and writing them.
  let regraded = first.length;
  for (let pass = 0; pass < 5; pass++) {
    const more = await regradeStatements(db, assignment.id, content, keys);
    const [head, ...rest] = more;
    if (!head) break;
    await db.batch([head, ...rest]);
    regraded += more.length;
  }
  return { regraded };
}

/** One conditional update per submitted attempt whose result changes. A row changed meanwhile is left alone. */
async function regradeStatements(db: DB, assignmentId: string, content: AssignmentContent, keys: AnswerKeys) {
  const rows = await db
    .select({ id: submissions.id, answers: submissions.answers, result: submissions.result })
    .from(submissions)
    .where(and(eq(submissions.assignmentId, assignmentId), eq(submissions.status, "submitted")));
  return rows.flatMap((row) => {
    const result = regradeSubmission(content, keys, row.answers, row.result);
    if (row.result && JSON.stringify(result) === JSON.stringify(row.result)) return [];
    return [
      db
        .update(submissions)
        .set({ result, score: result.score, maxScore: result.maxScore })
        .where(and(eq(submissions.id, row.id), row.result ? eq(submissions.result, row.result) : undefined)),
    ];
  });
}

export async function publishAssignment(db: DB, actor: Actor, assignmentId: string, now = new Date()): Promise<void> {
  const { assignment } = await ownAssignment(db, actor, assignmentId);
  parseContentAndKeys(assignment.content, assignment.keys);
  if (questionsOf(assignment.content).length === 0) throw new AppError("invalid", "Add at least one question before publishing.");
  await db
    .update(assignments)
    .set({ status: "published", updatedAt: nextVersion(assignment, now) })
    .where(eq(assignments.id, assignment.id));
}

/** Hides the assignment from students. Submitted work is kept and returns when it is published again. */
export async function unpublishAssignment(db: DB, actor: Actor, assignmentId: string, now = new Date()): Promise<void> {
  const { assignment } = await ownAssignment(db, actor, assignmentId);
  await db
    .update(assignments)
    .set({ status: "draft", updatedAt: nextVersion(assignment, now) })
    .where(eq(assignments.id, assignment.id));
}

/** Deletes the assignment and all work on it. Refused when students have submitted unless `deleteWork` is true. */
export async function deleteAssignment(db: DB, actor: Actor, assignmentId: string, options: { deleteWork?: boolean } = {}): Promise<void> {
  const { assignment } = await ownAssignment(db, actor, assignmentId);
  if (options.deleteWork !== true) {
    const [work] = await db
      .select({ id: submissions.id })
      .from(submissions)
      .where(and(eq(submissions.assignmentId, assignment.id), eq(submissions.status, "submitted")))
      .limit(1);
    if (work) throw new AppError("conflict", "Students have submitted work for this assignment. Confirm that you want to delete it too.");
  }
  await db.batch([
    db.delete(submissions).where(eq(submissions.assignmentId, assignment.id)),
    db.delete(assignments).where(eq(assignments.id, assignment.id)),
  ]);
}

/** Sets the order of the course's assignments. `orderedIds` must list each of them exactly once. */
export async function reorderAssignments(db: DB, actor: Actor, courseId: string, orderedIds: string[]): Promise<void> {
  const course = await ownCourse(db, actor, courseId);
  const existing = await db.select({ id: assignments.id }).from(assignments).where(eq(assignments.courseId, course.id));
  const known = new Set(existing.map((row) => row.id));
  const given = new Set(orderedIds);
  if (orderedIds.length !== known.size || given.size !== known.size || ![...given].every((id) => known.has(id))) {
    throw new AppError("conflict", "The list of assignments has changed. Reload the page and try again.");
  }
  const [head, ...rest] = orderedIds.map((id, position) => db.update(assignments).set({ position }).where(eq(assignments.id, id)));
  if (head) await db.batch([head, ...rest]);
}

export interface AssignmentSummary {
  id: string;
  title: string;
  templateId: string | null;
  datasetId: string;
  status: "draft" | "published";
  dueAt: Date | null;
  position: number;
  questionCount: number;
  maxScore: number;
  /** Enrolled students. */
  studentCount: number;
  /** Students with at least one submitted attempt. */
  submittedCount: number;
  /** Mean best-attempt percent of the students who submitted. */
  averagePercent: number | null;
  /** Students with written answers that still need the instructor. */
  awaitingGrading: number;
}

export async function listAssignments(db: DB, actor: Actor, courseId: string): Promise<AssignmentSummary[]> {
  const course = await ownCourse(db, actor, courseId);
  const [list, studentCount] = await Promise.all([
    courseAssignments(db, course.id),
    db.$count(enrollments, eq(enrollments.courseId, course.id)),
  ]);
  const work = groupWork(await loadSubmitted(db, list.map((assignment) => assignment.id)));
  return list.map((assignment) => {
    const byStudent = [...(work.get(assignment.id)?.values() ?? [])];
    return {
      id: assignment.id,
      title: assignment.title,
      templateId: assignment.templateId,
      datasetId: assignment.datasetId,
      status: assignment.status,
      dueAt: assignment.dueAt,
      position: assignment.position,
      questionCount: questionsOf(assignment.content).length,
      maxScore: maxScoreOf(assignment.content),
      studentCount,
      submittedCount: byStudent.length,
      averagePercent: mean(byStudent.map((item) => attemptPercent(item.best))),
      awaitingGrading: byStudent.filter((item) => item.needsGrading.length > 0).length,
    };
  });
}

/** In course order. Rows carry keys. Callers must have checked access to the course. */
export async function courseAssignments(db: DB, courseId: string): Promise<Assignment[]> {
  return db
    .select()
    .from(assignments)
    .where(eq(assignments.courseId, courseId))
    .orderBy(asc(assignments.position), asc(assignments.createdAt));
}

export interface AssignmentForEditing {
  id: string;
  course: { id: string; title: string; archived: boolean };
  templateId: string | null;
  datasetId: string;
  status: "draft" | "published";
  settings: AssignmentSettings;
  content: AssignmentContent;
  keys: AnswerKeys;
  maxScore: number;
  /** Submitted attempts; editing questions grades these again. */
  submissionCount: number;
  /** A draft that no student has started: the dataset may still be changed. */
  canChangeDataset: boolean;
}

/** Includes the answer keys: for the course's instructor only. */
export async function getAssignmentForEditing(db: DB, actor: Actor, assignmentId: string): Promise<AssignmentForEditing> {
  const { assignment, course } = await ownAssignment(db, actor, assignmentId);
  const attempts = await db
    .select({ status: submissions.status })
    .from(submissions)
    .where(eq(submissions.assignmentId, assignment.id));
  return {
    id: assignment.id,
    course: { id: course.id, title: course.title, archived: course.archived },
    templateId: assignment.templateId,
    datasetId: assignment.datasetId,
    status: assignment.status,
    settings: settingsOf(assignment),
    content: assignment.content,
    keys: assignment.keys,
    maxScore: maxScoreOf(assignment.content),
    submissionCount: attempts.filter((attempt) => attempt.status === "submitted").length,
    canChangeDataset: assignment.status === "draft" && attempts.length === 0,
  };
}
