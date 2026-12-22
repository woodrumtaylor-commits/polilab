import "server-only";
import { and, asc, eq, inArray } from "drizzle-orm";
import { applyManualGrade, bestAttempt, earnedPoints, isPending, maxScoreOf, questionsOf } from "@/lib/assignments/grade";
import type { AnswerKeys, Answers, AssignmentContent, GradeResult, QuestionType } from "@/lib/assignments/types";
import type { DB } from "@/lib/db/client";
import { submissions, users, type Assignment } from "@/lib/db/schema";
import { ownAssignment, ownCourse, ownSubmission, type Actor } from "./access";
import { courseAssignments } from "./assignments";
import { listEnrolled } from "./courses";
import { AppError } from "./errors";
import { attemptPercent, groupWork, loadSubmitted, mean, type StudentWork, type SubmittedAttempt } from "./scores";

/* ------------------------------------------------------ submission lists */

export interface AttemptSummary {
  submissionId: string;
  attempt: number;
  score: number;
  maxScore: number;
  percent: number | null;
  late: boolean;
  /** Questions waiting for the instructor. */
  pendingManual: number;
  submittedAt: Date | null;
}

function attemptSummary(attempt: SubmittedAttempt): AttemptSummary {
  return {
    submissionId: attempt.id,
    attempt: attempt.attempt,
    score: attempt.score,
    maxScore: attempt.maxScore,
    percent: attemptPercent(attempt),
    late: attempt.late,
    pendingManual: attempt.result.pendingManual,
    submittedAt: attempt.submittedAt,
  };
}

export interface StudentSubmissions {
  student: { id: string; name: string; email: string };
  attemptsUsed: number;
  /** The attempt that counts; null when nothing is submitted. */
  best: AttemptSummary | null;
  latest: AttemptSummary | null;
  /** Submission ids with written answers that still need grading and could change the grade. */
  needsGrading: string[];
}

/** One row per enrolled student, including those who have not submitted. */
export async function listSubmissions(
  db: DB,
  actor: Actor,
  assignmentId: string,
): Promise<{ assignment: { id: string; title: string; datasetId: string; maxScore: number }; course: { id: string; title: string }; students: StudentSubmissions[] }> {
  const { assignment, course } = await ownAssignment(db, actor, assignmentId);
  const [students, attempts] = await Promise.all([listEnrolled(db, course.id), loadSubmitted(db, [assignment.id])]);
  const work = groupWork(attempts).get(assignment.id);
  return {
    assignment: { id: assignment.id, title: assignment.title, datasetId: assignment.datasetId, maxScore: maxScoreOf(assignment.content) },
    course: { id: course.id, title: course.title },
    students: students.map(({ id, name, email }) => {
      const mine = work?.get(id);
      return {
        student: { id, name, email },
        attemptsUsed: mine?.attempts.length ?? 0,
        best: mine ? attemptSummary(mine.best) : null,
        latest: mine ? attemptSummary(mine.latest) : null,
        needsGrading: mine?.needsGrading.map((attempt) => attempt.id) ?? [],
      };
    }),
  };
}

export interface SubmissionForGrading {
  id: string;
  attempt: number;
  submittedAt: Date | null;
  late: boolean;
  answers: Answers;
  result: GradeResult;
  student: { id: string; name: string; email: string };
  assignment: { id: string; title: string; datasetId: string; dueAt: Date | null; content: AssignmentContent; keys: AnswerKeys };
  course: { id: string; title: string };
  /** All submitted attempts of this student, oldest first. */
  attempts: (AttemptSummary & { isBest: boolean })[];
  /** Next submission (of any student) that needs grading, or null. */
  nextToGrade: string | null;
}

/** A submitted attempt with answers, keys and results. Unsubmitted drafts are private to the student. */
export async function getSubmission(db: DB, actor: Actor, submissionId: string): Promise<SubmissionForGrading> {
  const { submission, assignment, course } = await ownSubmission(db, actor, submissionId);
  const [[student], siblings, list] = await Promise.all([
    db.select({ id: users.id, name: users.name, email: users.email }).from(users).where(eq(users.id, submission.studentId)),
    db
      .select()
      .from(submissions)
      .where(
        and(
          eq(submissions.assignmentId, assignment.id),
          eq(submissions.studentId, submission.studentId),
          eq(submissions.status, "submitted"),
        ),
      )
      .orderBy(asc(submissions.attempt)),
    listSubmissions(db, actor, assignment.id),
  ]);
  const attempts = siblings.map((row) => ({ ...row, result: row.result!, score: row.score ?? 0, maxScore: row.maxScore ?? 0 }));
  const best = bestAttempt(attempts);
  const queue = list.students.flatMap((row) => row.needsGrading);
  const here = queue.indexOf(submission.id);
  const next = here >= 0 ? (queue[here + 1] ?? queue.find((id) => id !== submission.id)) : queue[0];
  return {
    id: submission.id,
    attempt: submission.attempt,
    submittedAt: submission.submittedAt,
    late: submission.late,
    answers: submission.answers,
    result: submission.result!,
    student,
    assignment: {
      id: assignment.id,
      title: assignment.title,
      datasetId: assignment.datasetId,
      dueAt: assignment.dueAt,
      content: assignment.content,
      keys: assignment.keys,
    },
    course: { id: course.id, title: course.title },
    attempts: attempts.map((attempt) => ({ ...attemptSummary(attempt), isBest: attempt === best })),
    nextToGrade: next ?? null,
  };
}

/**
 * Sets the instructor's score (0 to the question's points) and comment for one question, and recomputes the totals.
 * Works on any question: on an automatically graded one it overrides the automatic score. `manualScore: null` undoes it.
 */
export async function gradeQuestion(
  db: DB,
  actor: Actor,
  submissionId: string,
  input: { questionId: string; manualScore: number | null; comment?: string },
): Promise<GradeResult> {
  for (let tries = 0; tries < 5; tries++) {
    const { submission } = await ownSubmission(db, actor, submissionId);
    let result: GradeResult;
    try {
      result = applyManualGrade(submission.result!, input.questionId, input);
    } catch (error) {
      if (error instanceof RangeError) throw new AppError("invalid", error.message);
      throw error;
    }
    const saved = await db
      .update(submissions)
      .set({ result, score: result.score, maxScore: result.maxScore })
      // Retries if another tab, or a change to the answer key, updated the result in between.
      .where(and(eq(submissions.id, submission.id), eq(submissions.result, submission.result!)))
      .returning({ id: submissions.id });
    if (saved.length > 0) return result;
  }
  throw new AppError("conflict", "This submission is being changed somewhere else. Reload the page and try again.");
}

/* --------------------------------------------------------- item analysis */

export interface ItemAnalysis {
  questionId: string;
  type: QuestionType;
  prompt: string;
  points: number;
  /** Students whose best attempt is included and who gave an answer. */
  answered: number;
  unanswered: number;
  /** Waiting for the instructor; left out of the two averages below. */
  pending: number;
  /** Share with full credit, 0-100; null when nothing is graded. */
  percentCorrect: number | null;
  meanScore: number | null;
  /** Choice questions: how many students chose each option. */
  options?: { optionId: string; text: string; count: number; correct: boolean }[];
  /** Numeric questions: the most common wrong answers, most frequent first (at most five). */
  commonWrong?: { value: number; count: number }[];
}

/** Per-question statistics over each enrolled student's best attempt. */
export async function getItemAnalysis(
  db: DB,
  actor: Actor,
  assignmentId: string,
): Promise<{ submittedCount: number; questions: ItemAnalysis[] }> {
  const { assignment } = await ownAssignment(db, actor, assignmentId);
  const work = groupWork(await loadSubmitted(db, [assignment.id])).get(assignment.id);
  const best = [...(work?.values() ?? [])].map((item) => item.best);
  const rows = best.length
    ? await db
        .select({ id: submissions.id, answers: submissions.answers })
        .from(submissions)
        .where(and(eq(submissions.assignmentId, assignment.id), inArray(submissions.id, best.map((attempt) => attempt.id))))
    : [];
  const answersById = new Map(rows.map((row) => [row.id, row.answers]));
  const attempts = best.map((attempt) => ({ result: attempt.result, answers: answersById.get(attempt.id) ?? {} }));
  return { submittedCount: attempts.length, questions: analyzeItems(assignment, attempts) };
}

function analyzeItems(assignment: Pick<Assignment, "content" | "keys">, attempts: { result: GradeResult; answers: Answers }[]): ItemAnalysis[] {
  return questionsOf(assignment.content).map((question) => {
    const rows = attempts.flatMap(({ result, answers }) => {
      const graded = Object.hasOwn(result.questions, question.id) ? result.questions[question.id] : undefined;
      const answer = Object.hasOwn(answers, question.id) ? answers[question.id] : undefined;
      return graded ? [{ graded, answer: answer?.type === question.type ? answer : undefined }] : [];
    });
    const graded = rows.map((row) => row.graded).filter((result) => !isPending(result));
    const answered = rows.filter(({ answer }) => {
      if (!answer) return false;
      if (answer.type === "numeric") return answer.value !== null;
      if (answer.type === "choice") return answer.optionId !== null;
      if (answer.type === "analysis") return answer.spec !== null;
      return answer.text.trim() !== "";
    }).length;

    const item: ItemAnalysis = {
      questionId: question.id,
      type: question.type,
      prompt: question.prompt,
      points: question.points,
      answered,
      unanswered: rows.length - answered,
      pending: rows.length - graded.length,
      percentCorrect: mean(graded.map((result) => (result.correct ? 100 : 0))),
      meanScore: mean(graded.map(earnedPoints)),
    };
    if (question.type === "choice") {
      const key = assignment.keys[question.id];
      item.options = question.options.map((option) => ({
        optionId: option.id,
        text: option.text,
        count: rows.filter(({ answer }) => answer?.type === "choice" && answer.optionId === option.id).length,
        correct: key?.type === "choice" && key.optionId === option.id,
      }));
    }
    if (question.type === "numeric") {
      const counts = new Map<number, number>();
      for (const { answer, graded: result } of rows) {
        if (answer?.type === "numeric" && answer.value !== null && !result.correct) {
          counts.set(answer.value, (counts.get(answer.value) ?? 0) + 1);
        }
      }
      item.commonWrong = [...counts]
        .map(([value, count]) => ({ value, count }))
        .sort((a, b) => b.count - a.count || a.value - b.value)
        .slice(0, 5);
    }
    return item;
  });
}

/* ------------------------------------------------------------- gradebook */

export interface GradebookCell {
  submissionId: string;
  points: number;
  maxScore: number;
  percent: number | null;
  late: boolean;
  /** Ungraded questions in the best attempt: the points shown may still go up. */
  pendingManual: number;
}

export interface Gradebook {
  course: { id: string; title: string; term: string };
  /** Published assignments in course order. */
  assignments: {
    id: string;
    title: string;
    datasetId: string;
    maxScore: number;
    dueAt: Date | null;
    submittedCount: number;
    averagePercent: number | null;
  }[];
  students: {
    id: string;
    name: string;
    email: string;
    /** Best attempt per assignment id; an assignment with nothing submitted is absent. */
    cells: Record<string, GradebookCell>;
    /** Points earned on all published assignments. */
    totalPoints: number;
    /** Mean percent over submitted assignments only; missing work does not lower it. */
    averagePercent: number | null;
    /** Points earned as a percent of the points on assignments that are submitted or past due, so missing past-due work counts as zero. */
    percentToDate: number | null;
  }[];
  /** Points available on all published assignments. */
  totalPossible: number;
}

export async function getGradebook(db: DB, actor: Actor, courseId: string, now = new Date()): Promise<Gradebook> {
  const course = await ownCourse(db, actor, courseId);
  const [students, all] = await Promise.all([listEnrolled(db, course.id), courseAssignments(db, course.id)]);
  const published = all
    .filter((assignment) => assignment.status === "published")
    .map((assignment) => ({ ...assignment, maxScore: maxScoreOf(assignment.content) }));
  const work = groupWork(await loadSubmitted(db, published.map((assignment) => assignment.id)));
  const workOf = (assignmentId: string, studentId: string): StudentWork | undefined => work.get(assignmentId)?.get(studentId);
  const sum = (values: number[]) => Math.round(values.reduce((total, value) => total + value, 0) * 1e6) / 1e6;

  return {
    course: { id: course.id, title: course.title, term: course.term },
    assignments: published.map((assignment) => {
      const bests = [...(work.get(assignment.id)?.values() ?? [])].map((item) => item.best);
      return {
        id: assignment.id,
        title: assignment.title,
        datasetId: assignment.datasetId,
        maxScore: assignment.maxScore,
        dueAt: assignment.dueAt,
        submittedCount: bests.length,
        averagePercent: mean(bests.map(attemptPercent)),
      };
    }),
    students: students.map(({ id, name, email }) => {
      const cells: Record<string, GradebookCell> = {};
      const counted: number[] = [];
      for (const assignment of published) {
        const best = workOf(assignment.id, id)?.best;
        if (best) {
          cells[assignment.id] = {
            submissionId: best.id,
            points: best.score,
            maxScore: best.maxScore,
            percent: attemptPercent(best),
            late: best.late,
            pendingManual: best.result.pendingManual,
          };
          counted.push(best.maxScore);
        } else if (assignment.dueAt && now > assignment.dueAt) {
          counted.push(assignment.maxScore);
        }
      }
      const totalPoints = sum(Object.values(cells).map((cell) => cell.points));
      const possible = sum(counted);
      return {
        id,
        name,
        email,
        cells,
        totalPoints,
        averagePercent: mean(Object.values(cells).map((cell) => cell.percent)),
        percentToDate: possible > 0 ? (totalPoints / possible) * 100 : null,
      };
    }),
    totalPossible: sum(published.map((assignment) => assignment.maxScore)),
  };
}

/** The gradebook as CSV: name, email, points per assignment (blank when nothing is submitted), total points. */
export async function getGradebookCsv(db: DB, actor: Actor, courseId: string, now = new Date()): Promise<string> {
  return gradebookToCsv(await getGradebook(db, actor, courseId, now));
}

export function gradebookToCsv(gradebook: Gradebook): string {
  const header = [
    "Name",
    "Email",
    ...gradebook.assignments.map((assignment) => `${assignment.title} (out of ${assignment.maxScore})`),
    `Total (out of ${gradebook.totalPossible})`,
  ];
  const rows = gradebook.students.map((student) => [
    student.name,
    student.email,
    ...gradebook.assignments.map((assignment) => student.cells[assignment.id]?.points ?? ""),
    student.totalPoints,
  ]);
  return [header, ...rows].map((row) => row.map(csvField).join(",")).join("\r\n") + "\r\n";
}

function csvField(value: string | number): string {
  if (typeof value === "number") return String(value);
  // Spreadsheets run text that starts like a formula. Names come from students, so neutralise it.
  const text = /^[\s]*[=+\-@]/.test(value) || /^[\t\r\n]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
