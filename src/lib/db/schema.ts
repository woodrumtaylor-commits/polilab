import { index, integer, real, sqliteTable, text, unique } from "drizzle-orm/sqlite-core";
import type { AnswerKeys, Answers, AssignmentContent, GradeResult, RevealPolicy } from "@/lib/assignments/types";
import type { AnalysisSpec } from "@/lib/stats/types";

const id = () => text("id").primaryKey();
const createdAt = () => integer("created_at", { mode: "timestamp_ms" }).notNull();

export const users = sqliteTable("users", {
  id: id(),
  /** Always stored lower-case. */
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  role: text("role", { enum: ["instructor", "student"] }).notNull(),
  /** True after an instructor set a temporary password: the student must choose a new one before doing anything else. */
  mustChangePassword: integer("must_change_password", { mode: "boolean" }).notNull().default(false),
  createdAt: createdAt(),
});

/** Failed sign-ins per key (e-mail, e-mail + address, or address) in a fixed time window. See lib/auth/throttle.ts. */
export const loginAttempts = sqliteTable("login_attempts", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  windowStartedAt: integer("window_started_at", { mode: "timestamp_ms" }).notNull(),
});

export const sessions = sqliteTable(
  "sessions",
  {
    /** SHA-256 of the session token; the token itself lives only in the user's cookie. */
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [index("sessions_user_idx").on(table.userId)],
);

export const courses = sqliteTable(
  "courses",
  {
    id: id(),
    instructorId: text("instructor_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    /** Free text, e.g. "Fall 2027". */
    term: text("term").notNull().default(""),
    /** A dataset id from lib/data/registry.ts. */
    datasetId: text("dataset_id").notNull(),
    /** Short code students type to enrol. */
    joinCode: text("join_code").notNull().unique(),
    archived: integer("archived", { mode: "boolean" }).notNull().default(false),
    createdAt: createdAt(),
  },
  (table) => [index("courses_instructor_idx").on(table.instructorId)],
);

export const enrollments = sqliteTable(
  "enrollments",
  {
    id: id(),
    courseId: text("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    studentId: text("student_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (table) => [
    unique("enrollments_course_student_unique").on(table.courseId, table.studentId),
    index("enrollments_student_idx").on(table.studentId),
  ],
);

export const assignments = sqliteTable(
  "assignments",
  {
    id: id(),
    courseId: text("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    /** Lab template this assignment was created from, if any. */
    templateId: text("template_id"),
    /**
     * Dataset the questions and keys are about: the lab template's, or the course's for blank assignments.
     * Always set by the app; the empty default exists only because SQLite needs one to add the column.
     */
    datasetId: text("dataset_id").notNull().default(""),
    title: text("title").notNull(),
    /** Markdown shown at the top of the assignment. */
    description: text("description").notNull().default(""),
    /** Student-safe questions. */
    content: text("content", { mode: "json" }).$type<AssignmentContent>().notNull(),
    /** Answer keys. Never send to students before the reveal policy allows it. */
    keys: text("keys", { mode: "json" }).$type<AnswerKeys>().notNull(),
    status: text("status", { enum: ["draft", "published"] })
      .notNull()
      .default("draft"),
    dueAt: integer("due_at", { mode: "timestamp_ms" }),
    /** null = unlimited attempts. The best attempt counts. */
    maxAttempts: integer("max_attempts"),
    lockAfterDue: integer("lock_after_due", { mode: "boolean" }).notNull().default(false),
    revealAnswers: text("reveal_answers").$type<RevealPolicy>().notNull().default("after_due"),
    /** Whether students see the plain-English reading of each result while they work on this assignment. */
    showReadings: integer("show_readings", { mode: "boolean" }).notNull().default(false),
    /** Order within the course. */
    position: integer("position").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [index("assignments_course_idx").on(table.courseId)],
);

export const submissions = sqliteTable(
  "submissions",
  {
    id: id(),
    assignmentId: text("assignment_id")
      .notNull()
      .references(() => assignments.id, { onDelete: "cascade" }),
    studentId: text("student_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** 1, 2, 3 ... At most one in_progress attempt per student and assignment. */
    attempt: integer("attempt").notNull(),
    status: text("status", { enum: ["in_progress", "submitted"] }).notNull(),
    answers: text("answers", { mode: "json" }).$type<Answers>().notNull(),
    /** Set when submitted. */
    result: text("result", { mode: "json" }).$type<GradeResult>(),
    score: real("score"),
    maxScore: real("max_score"),
    late: integer("late", { mode: "boolean" }).notNull().default(false),
    startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull(),
    submittedAt: integer("submitted_at", { mode: "timestamp_ms" }),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [
    unique("submissions_attempt_unique").on(table.assignmentId, table.studentId, table.attempt),
    index("submissions_student_idx").on(table.studentId),
  ],
);

export const savedAnalyses = sqliteTable(
  "saved_analyses",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    spec: text("spec", { mode: "json" }).$type<AnalysisSpec>().notNull(),
    createdAt: createdAt(),
  },
  (table) => [index("saved_analyses_user_idx").on(table.userId)],
);

export type User = typeof users.$inferSelect;
export type Course = typeof courses.$inferSelect;
export type Enrollment = typeof enrollments.$inferSelect;
export type Assignment = typeof assignments.$inferSelect;
export type Submission = typeof submissions.$inferSelect;
export type SavedAnalysis = typeof savedAnalyses.$inferSelect;
export type Role = User["role"];
