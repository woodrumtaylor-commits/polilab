import { migrateDb, openDb, type DB } from "@/lib/db/client";
import { enrollments, users } from "@/lib/db/schema";
import type { Answers, AssignmentSettings } from "@/lib/assignments/types";
import { sampleLab } from "@/lib/labs/templates/sample";
import type { Actor } from "./access";
import { createAssignmentFromTemplate, publishAssignment, updateAssignmentSettings } from "./assignments";
import { createCourse } from "./courses";
import { newId } from "./ids";

/* For tests only. */

export async function testDb(): Promise<DB> {
  const { db } = openDb(":memory:");
  await migrateDb(db);
  return db;
}

export const T0 = new Date("2027-01-10T12:00:00.000Z");
export const later = (days: number) => new Date(T0.getTime() + days * 86_400_000);

/** Inserts a user directly (skips the slow password hash). */
export async function addUser(db: DB, role: Actor["role"], name: string): Promise<Actor & { name: string; email: string }> {
  const user = { id: newId(), role, name, email: `${name.toLowerCase().replace(/\W+/g, ".")}@test.edu` };
  await db.insert(users).values({ ...user, passwordHash: "x", createdAt: T0 });
  return user;
}

export async function enrol(db: DB, courseId: string, ...students: Actor[]): Promise<void> {
  for (const student of students) {
    await db.insert(enrollments).values({ id: newId(), courseId, studentId: student.id, createdAt: T0 });
  }
}

export const settings = (overrides: Partial<AssignmentSettings> = {}): AssignmentSettings => ({
  title: "Lab 1",
  description: "",
  dueAt: null,
  maxAttempts: null,
  lockAfterDue: false,
  revealAnswers: "after_due",
  showReadings: false,
  ...overrides,
});

/** Two instructors, two courses, three students (Ann and Ben in course A, Cal in course B), one published lab in A. */
export async function world(overrides: Partial<AssignmentSettings> = {}) {
  const db = await testDb();
  const alice = await addUser(db, "instructor", "Alice Teacher");
  const bob = await addUser(db, "instructor", "Bob Teacher");
  const ann = await addUser(db, "student", "Ann Student");
  const ben = await addUser(db, "student", "Ben Student");
  const cal = await addUser(db, "student", "Cal Student");
  const courseA = await createCourse(db, alice, { title: "Course A", term: "Spring 2027", datasetId: "mini" }, T0);
  const courseB = await createCourse(db, bob, { title: "Course B", datasetId: "mini" }, T0);
  await enrol(db, courseA.id, ann, ben);
  await enrol(db, courseB.id, cal);
  const { id: labId } = await createAssignmentFromTemplate(db, alice, courseA.id, sampleLab.id, T0);
  await updateAssignmentSettings(db, alice, labId, settings(overrides), T0);
  await publishAssignment(db, alice, labId, T0);
  return { db, alice, bob, ann, ben, cal, courseA, courseB, labId };
}

/** Answers to the sample lab (6 points: q1 1, q2 1, q3 2, q4 2 written). */
export const perfect = (): Answers => ({
  q1: { type: "numeric", value: 1500 },
  q2: { type: "choice", optionId: "a" },
  q3: { type: "analysis", spec: { kind: "crosstab", dataset: "mini", weighted: true, row: "approve", col: "party" } },
  q4: { type: "text", text: "Democrats approve more." },
});
