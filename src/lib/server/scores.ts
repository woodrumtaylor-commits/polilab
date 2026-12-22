import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { attemptsNeedingGrading, bestAttempt, percentOf } from "@/lib/assignments/grade";
import type { GradeResult } from "@/lib/assignments/types";
import type { DB } from "@/lib/db/client";
import { assignments, enrollments, submissions } from "@/lib/db/schema";

/** A submitted attempt without its answers (enough for lists, averages and the gradebook). */
export interface SubmittedAttempt {
  id: string;
  assignmentId: string;
  studentId: string;
  attempt: number;
  score: number;
  maxScore: number;
  late: boolean;
  submittedAt: Date | null;
  result: GradeResult;
}

/** One student's submitted work on one assignment. */
export interface StudentWork {
  attempts: SubmittedAttempt[];
  best: SubmittedAttempt;
  latest: SubmittedAttempt;
  /** Attempts whose written answers still need the instructor and could change the grade. */
  needsGrading: SubmittedAttempt[];
}

/** Submitted attempts on these assignments by students who are currently enrolled in the course. */
export async function loadSubmitted(db: DB, assignmentIds: string[]): Promise<SubmittedAttempt[]> {
  if (assignmentIds.length === 0) return [];
  const rows = await db
    .select({
      id: submissions.id,
      assignmentId: submissions.assignmentId,
      studentId: submissions.studentId,
      attempt: submissions.attempt,
      late: submissions.late,
      submittedAt: submissions.submittedAt,
      result: submissions.result,
    })
    .from(submissions)
    .innerJoin(assignments, eq(submissions.assignmentId, assignments.id))
    .innerJoin(enrollments, and(eq(enrollments.courseId, assignments.courseId), eq(enrollments.studentId, submissions.studentId)))
    .where(and(inArray(submissions.assignmentId, assignmentIds), eq(submissions.status, "submitted")));
  return rows.flatMap(({ result, ...row }) => (result ? [{ ...row, result, score: result.score, maxScore: result.maxScore }] : []));
}

/** Groups attempts by assignment id, then student id. */
export function groupWork(attempts: SubmittedAttempt[]): Map<string, Map<string, StudentWork>> {
  const lists = new Map<string, Map<string, SubmittedAttempt[]>>();
  for (const attempt of attempts) {
    const byStudent = lists.get(attempt.assignmentId) ?? new Map<string, SubmittedAttempt[]>();
    lists.set(attempt.assignmentId, byStudent);
    byStudent.set(attempt.studentId, [...(byStudent.get(attempt.studentId) ?? []), attempt]);
  }
  return new Map(
    [...lists].map(([assignmentId, byStudent]) => [
      assignmentId,
      new Map([...byStudent].map(([studentId, list]) => [studentId, summarizeWork(list)])),
    ]),
  );
}

function summarizeWork(list: SubmittedAttempt[]): StudentWork {
  const attempts = [...list].sort((a, b) => a.attempt - b.attempt);
  return {
    attempts,
    best: bestAttempt(attempts)!,
    latest: attempts[attempts.length - 1],
    needsGrading: attemptsNeedingGrading(attempts),
  };
}

export const attemptPercent = (attempt: { score: number; maxScore: number }) => percentOf(attempt.score, attempt.maxScore);

/** Average of the numbers present, or null when there are none. */
export function mean(values: (number | null)[]): number | null {
  const present = values.filter((value) => value !== null);
  return present.length > 0 ? present.reduce((sum, value) => sum + value, 0) / present.length : null;
}
