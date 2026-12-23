import "server-only";
import { and, asc, eq, exists, inArray, sql } from "drizzle-orm";
import {
  bestAttempt,
  canRevealAnswers,
  gradeSubmission,
  isPastDue,
  maxScoreOf,
  percentOf,
  studentAttempt,
  studentContent,
  submitBlock,
  SUBMIT_BLOCK_MESSAGES,
  type StudentAttemptView,
} from "@/lib/assignments/grade";
import type { Answers, AssignmentContent, RevealPolicy } from "@/lib/assignments/types";
import type { DB } from "@/lib/db/client";
import { assignments, submissions, type Assignment, type Course, type Submission } from "@/lib/db/schema";
import { assertStudent, enrolledAssignment, enrolledCourse, type Actor } from "./access";
import { settingsOf } from "./assignments";
import { listStudentCourses, type StudentCourse } from "./enrollment";
import { AppError } from "./errors";
import { newId } from "./ids";
import { parseAnswers } from "./schemas";

/* Everything exported from this file is returned to students. No return value may contain an `Assignment` row
   or `AnswerKeys`; correct answers appear only in StudentAttemptView.revealed. */

const ARCHIVED = "This course has been archived and no longer accepts work.";

/** Why this student cannot submit now (a sentence for them to read), or null when they can. */
function blockMessage(assignment: Assignment, course: { archived: boolean }, submittedCount: number, now: Date): string | null {
  if (course.archived) return ARCHIVED;
  const block = submitBlock(settingsOf(assignment), submittedCount, now);
  return block ? SUBMIT_BLOCK_MESSAGES[block] : null;
}

export interface StudentAssignmentSummary {
  id: string;
  courseId: string;
  /** Dataset the workspace must load for this assignment. */
  datasetId: string;
  title: string;
  status: "not_started" | "in_progress" | "submitted";
  /** True when an unsubmitted attempt is saved, including a second try after submitting. */
  hasDraft: boolean;
  dueAt: Date | null;
  /** Past due with nothing submitted. */
  overdue: boolean;
  /** The best attempt was submitted after the due date. */
  late: boolean;
  attemptsUsed: number;
  /** null = unlimited. */
  maxAttempts: number | null;
  /** Best attempt; null until something is submitted. */
  bestScore: number | null;
  bestPercent: number | null;
  maxScore: number;
  /** Questions of the best attempt the instructor has not graded yet. */
  pendingManual: number;
  /** null when the student can submit now, otherwise the reason they cannot. */
  blocked: string | null;
}

async function summarize(db: DB, actor: Actor, studentCourses: Pick<StudentCourse, "id" | "archived">[], now: Date) {
  const courseIds = studentCourses.map((course) => course.id);
  if (courseIds.length === 0) return [];
  const list = await db
    .select()
    .from(assignments)
    .where(and(inArray(assignments.courseId, courseIds), eq(assignments.status, "published")))
    .orderBy(asc(assignments.position), asc(assignments.createdAt));
  if (list.length === 0) return [];
  const mine = await db
    .select()
    .from(submissions)
    .where(and(eq(submissions.studentId, actor.id), inArray(submissions.assignmentId, list.map((assignment) => assignment.id))));

  return list.map((assignment): StudentAssignmentSummary => {
    const attempts = mine.filter((row) => row.assignmentId === assignment.id);
    const submitted = attempts.filter((row) => row.status === "submitted");
    const hasDraft = submitted.length < attempts.length;
    const best = bestAttempt(submitted);
    const maxScore = maxScoreOf(assignment.content);
    const course = studentCourses.find((item) => item.id === assignment.courseId)!;
    return {
      id: assignment.id,
      courseId: assignment.courseId,
      datasetId: assignment.datasetId,
      title: assignment.title,
      status: best ? "submitted" : hasDraft ? "in_progress" : "not_started",
      hasDraft,
      dueAt: assignment.dueAt,
      overdue: !best && isPastDue(settingsOf(assignment), now),
      late: best?.late ?? false,
      attemptsUsed: submitted.length,
      maxAttempts: assignment.maxAttempts,
      bestScore: best?.score ?? null,
      bestPercent: best ? percentOf(best.score ?? 0, best.maxScore ?? maxScore) : null,
      maxScore,
      pendingManual: best?.result?.pendingManual ?? 0,
      blocked: blockMessage(assignment, course, submitted.length, now),
    };
  });
}

/** Published assignments of a course the student is enrolled in, in course order. */
export async function listStudentAssignments(
  db: DB,
  actor: Actor,
  courseId: string,
  now = new Date(),
): Promise<{ course: StudentCourse; assignments: StudentAssignmentSummary[] }> {
  await enrolledCourse(db, actor, courseId);
  const course = (await listStudentCourses(db, actor)).find((item) => item.id === courseId)!;
  return { course, assignments: await summarize(db, actor, [course], now) };
}

/** Work the student has not submitted yet and still can, across active courses: soonest due date first, undated last. */
export async function listStudentToDo(
  db: DB,
  actor: Actor,
  now = new Date(),
): Promise<(StudentAssignmentSummary & { courseTitle: string })[]> {
  assertStudent(actor);
  const active = (await listStudentCourses(db, actor)).filter((course) => !course.archived);
  const all = await summarize(db, actor, active, now);
  return all
    .filter((item) => item.status !== "submitted" && item.blocked === null)
    .sort((a, b) => (a.dueAt?.getTime() ?? Infinity) - (b.dueAt?.getTime() ?? Infinity) || 0)
    .map((item) => ({ ...item, courseTitle: active.find((course) => course.id === item.courseId)!.title }));
}

export interface StudentAssignmentView {
  id: string;
  course: { id: string; title: string; archived: boolean };
  title: string;
  description: string;
  /** Dataset the workspace must load: the answer keys are only valid for it. */
  datasetId: string;
  dueAt: string | null;
  pastDue: boolean;
  maxAttempts: number | null;
  lockAfterDue: boolean;
  revealAnswers: RevealPolicy;
  /** Whether the workspace shows the plain-English reading of each result in this assignment. */
  showReadings: boolean;
  maxScore: number;
  content: AssignmentContent;
  /** Number of the attempt being worked on. Send it back with saveDraft and submitAttempt. */
  currentAttempt: number;
  /** Saved answers of the current attempt; null when nothing is saved yet. */
  draft: { answers: Answers; savedAt: string } | null;
  attemptsUsed: number;
  /** null when the student can submit now, otherwise the reason they cannot. */
  blocked: string | null;
  /** Submitted attempts, oldest first. */
  attempts: StudentAttemptView[];
  /** Number of the attempt that counts. */
  bestAttempt: number | null;
}

async function myAttempts(db: DB, actor: Actor, assignmentId: string): Promise<{ submitted: Submission[]; draft: Submission | null }> {
  const rows = await db
    .select()
    .from(submissions)
    .where(and(eq(submissions.assignmentId, assignmentId), eq(submissions.studentId, actor.id)))
    .orderBy(asc(submissions.attempt));
  return {
    submitted: rows.filter((row) => row.status === "submitted"),
    draft: rows.find((row) => row.status === "in_progress") ?? null,
  };
}

/** Attempt numbers only grow, so a late autosave can never overwrite or reopen submitted work. */
const nextAttempt = (submitted: Submission[]) => Math.max(0, ...submitted.map((row) => row.attempt)) + 1;

export async function openAssignment(db: DB, actor: Actor, assignmentId: string, now = new Date()): Promise<StudentAssignmentView> {
  const { assignment, course } = await enrolledAssignment(db, actor, assignmentId);
  const { submitted, draft } = await myAttempts(db, actor, assignment.id);
  return buildView(assignment, course, submitted, draft, now);
}

function buildView(assignment: Assignment, course: Course, submitted: Submission[], draft: Submission | null, now: Date): StudentAssignmentView {
  const rules = settingsOf(assignment);
  const reveal = canRevealAnswers(rules, submitted.length, now);
  return {
    id: assignment.id,
    course: { id: course.id, title: course.title, archived: course.archived },
    title: assignment.title,
    description: assignment.description,
    datasetId: assignment.datasetId,
    dueAt: rules.dueAt,
    pastDue: isPastDue(rules, now),
    maxAttempts: assignment.maxAttempts,
    lockAfterDue: assignment.lockAfterDue,
    revealAnswers: assignment.revealAnswers,
    showReadings: assignment.showReadings,
    maxScore: maxScoreOf(assignment.content),
    content: studentContent(assignment.content),
    currentAttempt: draft?.attempt ?? nextAttempt(submitted),
    draft: draft ? { answers: draft.answers, savedAt: draft.updatedAt.toISOString() } : null,
    attemptsUsed: submitted.length,
    blocked: blockMessage(assignment, course, submitted.length, now),
    attempts: submitted.flatMap((row) =>
      row.result ? [studentAttempt(assignment.content, assignment.keys, { ...row, result: row.result }, reveal)] : [],
    ),
    bestAttempt: bestAttempt(submitted)?.attempt ?? null,
  };
}

const ALREADY_SUBMITTED = "This attempt has already been submitted. Reload the page to see your result.";

/** Checks that this student may write to this attempt now, then saves the answers as its draft. */
async function writeDraft(db: DB, actor: Actor, assignmentId: string, input: { attempt: number; answers: unknown }, now: Date) {
  const { assignment, course } = await enrolledAssignment(db, actor, assignmentId);
  const { submitted } = await myAttempts(db, actor, assignment.id);
  if (submitted.some((row) => row.attempt === input.attempt)) throw new AppError("conflict", ALREADY_SUBMITTED);
  const blocked = blockMessage(assignment, course, submitted.length, now);
  if (blocked) throw new AppError("forbidden", blocked);
  if (input.attempt !== nextAttempt(submitted)) throw new AppError("conflict", "This page is out of date. Reload it and try again.");

  const answers = parseAnswers(assignment.content, input.answers);
  // One statement, so two tabs saving at once cannot create two attempts or touch a submitted one.
  const [draft] = await db
    .insert(submissions)
    .values({
      id: newId(),
      assignmentId: assignment.id,
      studentId: actor.id,
      attempt: input.attempt,
      status: "in_progress",
      answers,
      startedAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [submissions.assignmentId, submissions.studentId, submissions.attempt],
      set: { answers, updatedAt: now },
      setWhere: eq(submissions.status, "in_progress"),
    })
    .returning({ id: submissions.id });
  if (!draft) throw new AppError("conflict", ALREADY_SUBMITTED);
  return { assignment, answers, draftId: draft.id };
}

/** Autosave. The first save starts the attempt. `answers` replaces everything saved before. */
export async function saveDraft(
  db: DB,
  actor: Actor,
  assignmentId: string,
  input: { attempt: number; answers: unknown },
  now = new Date(),
): Promise<{ savedAt: string }> {
  await writeDraft(db, actor, assignmentId, input, now);
  return { savedAt: now.toISOString() };
}

/** Grades and records the attempt, and returns the whole refreshed view (the new attempt is the last in `attempts`). */
export async function submitAttempt(
  db: DB,
  actor: Actor,
  assignmentId: string,
  input: { attempt: number; answers: unknown },
  now = new Date(),
): Promise<StudentAssignmentView> {
  for (let tries = 0; tries < 5; tries++) {
    const { assignment, answers, draftId } = await writeDraft(db, actor, assignmentId, input, now);
    const result = gradeSubmission(assignment.content, assignment.keys, answers);
    const recorded = await db
      .update(submissions)
      .set({
        status: "submitted",
        answers,
        result,
        score: result.score,
        maxScore: result.maxScore,
        late: isPastDue(settingsOf(assignment), now),
        submittedAt: now,
        updatedAt: now,
      })
      .where(
        and(
          eq(submissions.id, draftId),
          eq(submissions.status, "in_progress"),
          // The instructor has not changed the questions, keys or settings since we read them.
          exists(
            db
              .select({ one: sql`1` })
              .from(assignments)
              .where(
                and(
                  eq(assignments.id, assignment.id),
                  eq(assignments.updatedAt, assignment.updatedAt),
                  eq(assignments.status, "published"),
                ),
              ),
          ),
        ),
      )
      .returning({ id: submissions.id });
    if (recorded.length > 0) return openAssignment(db, actor, assignmentId, now);
    // Otherwise something changed under us: start over with fresh data (which reports a duplicate submit).
  }
  throw new AppError("conflict", "Your instructor is editing this assignment right now. Your answers are saved: try again in a moment.");
}
