import "server-only";
import { and, desc, eq } from "drizzle-orm";
import type { DB } from "@/lib/db/client";
import { courses, enrollments, users } from "@/lib/db/schema";
import { assertStudent, type Actor } from "./access";
import { AppError } from "./errors";
import { newId, normalizeJoinCode } from "./ids";

export interface JoinableCourse {
  id: string;
  title: string;
  term: string;
  instructorName: string;
  joinCode: string;
}

/** What someone holding a join code may see before signing in. Archived courses cannot be joined. */
export async function findJoinableCourse(db: DB, joinCode: unknown): Promise<JoinableCourse | null> {
  if (typeof joinCode !== "string" || joinCode.length > 40) return null;
  const [row] = await db
    .select({ id: courses.id, title: courses.title, term: courses.term, instructorName: users.name, joinCode: courses.joinCode })
    .from(courses)
    .innerJoin(users, eq(courses.instructorId, users.id))
    .where(and(eq(courses.joinCode, normalizeJoinCode(joinCode)), eq(courses.archived, false)))
    .limit(1);
  return row ?? null;
}

/** Enrols a signed-in student. Joining twice is harmless. */
export async function joinCourse(db: DB, actor: Actor, joinCode: unknown, now = new Date()): Promise<{ courseId: string }> {
  assertStudent(actor);
  const course = await findJoinableCourse(db, joinCode);
  if (!course) throw new AppError("not_found", "No open course uses that code. Check it with your instructor.");
  await db
    .insert(enrollments)
    .values({ id: newId(), courseId: course.id, studentId: actor.id, createdAt: now })
    .onConflictDoNothing();
  return { courseId: course.id };
}

export interface StudentCourse {
  id: string;
  title: string;
  term: string;
  datasetId: string;
  instructorName: string;
  /** Archived courses can be read but no longer accept work. */
  archived: boolean;
}

/** The student's courses, newest enrolment first. */
export async function listStudentCourses(db: DB, actor: Actor): Promise<StudentCourse[]> {
  assertStudent(actor);
  return db
    .select({
      id: courses.id,
      title: courses.title,
      term: courses.term,
      datasetId: courses.datasetId,
      instructorName: users.name,
      archived: courses.archived,
    })
    .from(enrollments)
    .innerJoin(courses, eq(enrollments.courseId, courses.id))
    .innerJoin(users, eq(courses.instructorId, users.id))
    .where(eq(enrollments.studentId, actor.id))
    .orderBy(desc(enrollments.createdAt), courses.title);
}
