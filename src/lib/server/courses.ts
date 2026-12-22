import "server-only";
import { and, count, desc, eq, inArray, sql } from "drizzle-orm";
import { hashPassword } from "@/lib/auth/password";
import { DEFAULT_DATASET_ID } from "@/lib/config";
import type { DB } from "@/lib/db/client";
import { assignments, courses, enrollments, sessions, users, type Course } from "@/lib/db/schema";
import { assertInstructor, ownCourse, type Actor } from "./access";
import { listAssignments, type AssignmentSummary } from "./assignments";
import { AppError, isUniqueViolation, notFoundError } from "./errors";
import { newId, newJoinCode, newTemporaryPassword } from "./ids";
import { courseTermSchema, courseTitleSchema, datasetIdSchema, parse } from "./schemas";
import { attemptPercent, groupWork, loadSubmitted, mean } from "./scores";

/** Runs a write that needs a fresh join code, trying again in the unlikely case the code is taken. */
async function withFreshJoinCode<T>(write: (joinCode: string) => Promise<T>): Promise<T> {
  for (let tries = 0; ; tries++) {
    try {
      return await write(newJoinCode());
    } catch (error) {
      if (tries >= 5 || !isUniqueViolation(error)) throw error;
    }
  }
}

export async function createCourse(
  db: DB,
  actor: Actor,
  input: { title: unknown; term?: unknown; datasetId?: unknown },
  now = new Date(),
): Promise<Course> {
  assertInstructor(actor);
  const values = {
    title: parse(courseTitleSchema, input.title),
    term: parse(courseTermSchema, input.term ?? ""),
    datasetId: parse(datasetIdSchema, input.datasetId ?? DEFAULT_DATASET_ID),
  };
  const [course] = await withFreshJoinCode((joinCode) =>
    db.insert(courses).values({ id: newId(), instructorId: actor.id, joinCode, createdAt: now, ...values }).returning(),
  );
  return course;
}

export async function updateCourse(db: DB, actor: Actor, courseId: string, input: { title: unknown; term?: unknown }): Promise<void> {
  const course = await ownCourse(db, actor, courseId);
  await db
    .update(courses)
    .set({ title: parse(courseTitleSchema, input.title), term: parse(courseTermSchema, input.term ?? course.term) })
    .where(eq(courses.id, course.id));
}

/** Archived courses cannot be joined and accept no new work; everything stays readable. */
export async function setCourseArchived(db: DB, actor: Actor, courseId: string, archived: boolean): Promise<void> {
  const course = await ownCourse(db, actor, courseId);
  await db.update(courses).set({ archived }).where(eq(courses.id, course.id));
}

/** The old code stops working at once; students already enrolled stay enrolled. */
export async function regenerateJoinCode(db: DB, actor: Actor, courseId: string): Promise<string> {
  const course = await ownCourse(db, actor, courseId);
  return withFreshJoinCode(async (joinCode) => {
    await db.update(courses).set({ joinCode }).where(eq(courses.id, course.id));
    return joinCode;
  });
}

export interface CourseSummary {
  id: string;
  title: string;
  term: string;
  datasetId: string;
  joinCode: string;
  archived: boolean;
  createdAt: Date;
  studentCount: number;
  assignmentCount: number;
  publishedCount: number;
}

/** The instructor's courses, newest first, archived ones included. */
export async function listInstructorCourses(db: DB, actor: Actor): Promise<CourseSummary[]> {
  assertInstructor(actor);
  const mine = await db.select().from(courses).where(eq(courses.instructorId, actor.id)).orderBy(desc(courses.createdAt));
  return withCounts(db, mine);
}

async function withCounts(db: DB, list: Course[]): Promise<CourseSummary[]> {
  const ids = list.map((course) => course.id);
  if (ids.length === 0) return [];
  const [students, labs] = await Promise.all([
    db
      .select({ courseId: enrollments.courseId, n: count() })
      .from(enrollments)
      .where(inArray(enrollments.courseId, ids))
      .groupBy(enrollments.courseId),
    db
      .select({
        courseId: assignments.courseId,
        n: count(),
        published: sql<number>`sum(case when ${assignments.status} = 'published' then 1 else 0 end)`,
      })
      .from(assignments)
      .where(inArray(assignments.courseId, ids))
      .groupBy(assignments.courseId),
  ]);
  return list.map((course) => {
    const lab = labs.find((row) => row.courseId === course.id);
    return {
      id: course.id,
      title: course.title,
      term: course.term,
      datasetId: course.datasetId,
      joinCode: course.joinCode,
      archived: course.archived,
      createdAt: course.createdAt,
      studentCount: students.find((row) => row.courseId === course.id)?.n ?? 0,
      assignmentCount: lab?.n ?? 0,
      publishedCount: lab?.published ?? 0,
    };
  });
}

/** A course with its counts and its assignments (with their statistics). */
export async function getCourseOverview(
  db: DB,
  actor: Actor,
  courseId: string,
): Promise<{ course: CourseSummary; assignments: AssignmentSummary[] }> {
  const course = await ownCourse(db, actor, courseId);
  const [[summary], list] = await Promise.all([withCounts(db, [course]), listAssignments(db, actor, courseId)]);
  return { course: summary, assignments: list };
}

export interface RosterStudent {
  id: string;
  name: string;
  email: string;
  enrolledAt: Date;
  /** Published assignments with at least one submitted attempt. */
  submittedCount: number;
  /** Mean best-attempt percent over the assignments they submitted; null when none. */
  averagePercent: number | null;
}

export async function getRoster(
  db: DB,
  actor: Actor,
  courseId: string,
): Promise<{ course: Course; publishedCount: number; students: RosterStudent[] }> {
  const course = await ownCourse(db, actor, courseId);
  const [students, published] = await Promise.all([listEnrolled(db, course.id), publishedIds(db, course.id)]);
  const work = [...groupWork(await loadSubmitted(db, published)).values()];
  return {
    course,
    publishedCount: published.length,
    students: students.map((student) => {
      const bests = work.flatMap((byStudent) => byStudent.get(student.id)?.best ?? []);
      return { ...student, submittedCount: bests.length, averagePercent: mean(bests.map(attemptPercent)) };
    }),
  };
}

/** Enrolled students ordered by name. Callers must have checked course ownership. */
export async function listEnrolled(db: DB, courseId: string): Promise<{ id: string; name: string; email: string; enrolledAt: Date }[]> {
  const rows = await db
    .select({ id: users.id, name: users.name, email: users.email, enrolledAt: enrollments.createdAt })
    .from(enrollments)
    .innerJoin(users, eq(enrollments.studentId, users.id))
    .where(eq(enrollments.courseId, courseId));
  return rows.sort((a, b) => a.name.localeCompare(b.name) || a.email.localeCompare(b.email));
}

async function publishedIds(db: DB, courseId: string): Promise<string[]> {
  const rows = await db
    .select({ id: assignments.id })
    .from(assignments)
    .where(and(eq(assignments.courseId, courseId), eq(assignments.status, "published")));
  return rows.map((row) => row.id);
}

async function ownStudent(db: DB, actor: Actor, courseId: string, studentId: string) {
  const course = await ownCourse(db, actor, courseId);
  const [student] = await db
    .select({ enrollmentId: enrollments.id, id: users.id, role: users.role })
    .from(enrollments)
    .innerJoin(users, eq(enrollments.studentId, users.id))
    .where(and(eq(enrollments.courseId, course.id), eq(enrollments.studentId, studentId)))
    .limit(1);
  if (!student) throw notFoundError("student");
  return student;
}

/** Removes a student from the course. Their account and submitted work are kept, and reappear if they join again. */
export async function removeStudent(db: DB, actor: Actor, courseId: string, studentId: string): Promise<void> {
  const student = await ownStudent(db, actor, courseId, studentId);
  await db.delete(enrollments).where(eq(enrollments.id, student.enrollmentId));
}

/**
 * Replaces a student's password with a random temporary one and returns it (this is the only time it is readable).
 * The student is signed out everywhere and must choose a new password at the next sign-in.
 */
export async function setTemporaryPassword(db: DB, actor: Actor, courseId: string, studentId: string): Promise<string> {
  const student = await ownStudent(db, actor, courseId, studentId);
  if (student.role !== "student") throw new AppError("forbidden", "Only student passwords can be reset.");
  const password = newTemporaryPassword();
  const passwordHash = await hashPassword(password);
  await db.batch([
    db.update(users).set({ passwordHash, mustChangePassword: true }).where(eq(users.id, student.id)),
    db.delete(sessions).where(eq(sessions.userId, student.id)),
  ]);
  return password;
}
