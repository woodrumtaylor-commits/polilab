import "server-only";
import { and, eq } from "drizzle-orm";
import type { CurrentUser } from "@/lib/auth/session";
import type { DB } from "@/lib/db/client";
import { assignments, courses, enrollments, submissions, type Assignment, type Course, type Submission } from "@/lib/db/schema";
import { AppError, notFoundError } from "./errors";

/** The person a query or action runs for. Always derived from the session, never from the request. */
export type Actor = Pick<CurrentUser, "id" | "role">;

function assertRole(actor: Actor, role: Actor["role"]): void {
  if (actor.role !== role) {
    throw new AppError("forbidden", role === "instructor" ? "Only instructors can do that." : "Only students can do that.");
  }
}

export const assertInstructor = (actor: Actor) => assertRole(actor, "instructor");
export const assertStudent = (actor: Actor) => assertRole(actor, "student");

/* Every instructor function loads its record through one of these three, which check ownership in the query itself. */

export async function ownCourse(db: DB, actor: Actor, courseId: string): Promise<Course> {
  assertInstructor(actor);
  const [course] = await db
    .select()
    .from(courses)
    .where(and(eq(courses.id, courseId), eq(courses.instructorId, actor.id)))
    .limit(1);
  if (!course) throw notFoundError("course");
  return course;
}

export async function ownAssignment(db: DB, actor: Actor, assignmentId: string): Promise<{ assignment: Assignment; course: Course }> {
  assertInstructor(actor);
  const [row] = await db
    .select({ assignment: assignments, course: courses })
    .from(assignments)
    .innerJoin(courses, eq(assignments.courseId, courses.id))
    .where(and(eq(assignments.id, assignmentId), eq(courses.instructorId, actor.id)))
    .limit(1);
  if (!row) throw notFoundError("assignment");
  return row;
}

export async function ownSubmission(
  db: DB,
  actor: Actor,
  submissionId: string,
): Promise<{ submission: Submission; assignment: Assignment; course: Course }> {
  assertInstructor(actor);
  const [row] = await db
    .select({ submission: submissions, assignment: assignments, course: courses })
    .from(submissions)
    .innerJoin(assignments, eq(submissions.assignmentId, assignments.id))
    .innerJoin(courses, eq(assignments.courseId, courses.id))
    .where(and(eq(submissions.id, submissionId), eq(courses.instructorId, actor.id), eq(submissions.status, "submitted")))
    .limit(1);
  if (!row) throw notFoundError("submission");
  return row;
}

/* Every student function loads its record through one of these two, which check enrolment in the query itself. */

export async function enrolledCourse(db: DB, actor: Actor, courseId: string): Promise<Course> {
  assertStudent(actor);
  const [row] = await db
    .select({ course: courses })
    .from(enrollments)
    .innerJoin(courses, eq(enrollments.courseId, courses.id))
    .where(and(eq(enrollments.studentId, actor.id), eq(courses.id, courseId)))
    .limit(1);
  if (!row) throw notFoundError("course");
  return row.course;
}

/** Published assignments only. The result carries the keys: never return it to a student as is. */
export async function enrolledAssignment(db: DB, actor: Actor, assignmentId: string): Promise<{ assignment: Assignment; course: Course }> {
  assertStudent(actor);
  const [row] = await db
    .select({ assignment: assignments, course: courses })
    .from(assignments)
    .innerJoin(courses, eq(assignments.courseId, courses.id))
    .innerJoin(enrollments, and(eq(enrollments.courseId, courses.id), eq(enrollments.studentId, actor.id)))
    .where(and(eq(assignments.id, assignmentId), eq(assignments.status, "published")))
    .limit(1);
  if (!row) throw notFoundError("assignment");
  return row;
}
