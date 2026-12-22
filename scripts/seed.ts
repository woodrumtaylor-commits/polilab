/**
 * Creates the demo course: one instructor, 14 students and assignments with realistic submissions.
 *
 *   npm run db:seed            (uses DATABASE_URL, or the local .data/polilab.db)
 *
 * Safe to run again: it deletes and recreates only the demo accounts (@polilab.test) and what belongs to them.
 * Do not run it against a database with real students: the demo password is public.
 */
import "./lib/allow-server-only";
import { inArray } from "drizzle-orm";
import { questionsOf } from "../src/lib/assignments/grade";
import type { Answer, AnswerKey, Answers, AssignmentSettings, Question } from "../src/lib/assignments/types";
import { hashPassword } from "../src/lib/auth/password";
import { DEFAULT_DATASET_ID } from "../src/lib/config";
import { getDb } from "../src/lib/db/client";
import { courses, enrollments, users } from "../src/lib/db/schema";
import { getLabTemplate, listLabTemplates } from "../src/lib/labs";
import type { Actor } from "../src/lib/server/access";
import { createAssignmentFromTemplate, publishAssignment, updateAssignmentSettings } from "../src/lib/server/assignments";
import { DEMO_EMAILS, DEMO_PASSWORD } from "../src/lib/server/demo";
import { gradeQuestion, listSubmissions } from "../src/lib/server/grading";
import { newId, newJoinCode } from "../src/lib/server/ids";
import { saveDraft, submitAttempt } from "../src/lib/server/student";
import type { AnalysisSpec } from "../src/lib/stats/types";

const DAY = 86_400_000;

/** Name, share of questions answered correctly, and habits. */
const STUDENTS: { name: string; email: string; skill: number; late?: boolean; skips?: number[] }[] = [
  { name: "Jordan Rivera", email: DEMO_EMAILS.student, skill: 0.8 },
  { name: "Amara Okafor", email: "amara.okafor@polilab.test", skill: 0.97 },
  { name: "Ben Kowalski", email: "ben.kowalski@polilab.test", skill: 0.7, late: true },
  { name: "Camila Torres", email: "camila.torres@polilab.test", skill: 0.85 },
  { name: "Daniel Nguyen", email: "daniel.nguyen@polilab.test", skill: 0.6, skips: [1] },
  { name: "Elena Petrova", email: "elena.petrova@polilab.test", skill: 0.9 },
  { name: "Fatima Haddad", email: "fatima.haddad@polilab.test", skill: 0.75 },
  { name: "Grace Whitfield", email: "grace.whitfield@polilab.test", skill: 0.95 },
  { name: "Hiro Tanaka", email: "hiro.tanaka@polilab.test", skill: 0.65, late: true },
  { name: "Isaac Goldberg", email: "isaac.goldberg@polilab.test", skill: 0.5, skips: [2] },
  { name: "Jasmine Carter", email: "jasmine.carter@polilab.test", skill: 0.88 },
  { name: "Liam O'Connell", email: "liam.oconnell@polilab.test", skill: 0.55 },
  { name: "Maya Patel", email: "maya.patel@polilab.test", skill: 0.92 },
  { name: "Noah Bergstrom", email: "noah.bergstrom@polilab.test", skill: 0.4, skips: [0, 1, 2] },
];

/** Repeatable pseudo-random numbers (mulberry32), so every seed gives the same course. */
let state = 20270110;
function random(): number {
  state = (state + 0x6d2b79f5) >>> 0;
  let t = state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = <T>(items: T[]): T => items[Math.floor(random() * items.length)];

const WRITTEN = [
  "The two groups differ in the direction we would expect. The gap in column percentages is large, so party looks strongly related to this opinion.",
  "Comparing the column percentages, one group is clearly more likely to support it than the other.",
  "There is a relationship, because the percentages are not the same in each column. The chi-square test suggests it is not just sampling error.",
  "I think they are different but the difference is kind of small.",
  "The table shows more people in the first group. This proves that party causes the opinion.",
];

/** A specification that satisfies an analysis key. */
function specFor(key: Extract<AnswerKey, { type: "analysis" }>, dataset: string): AnalysisSpec {
  const { kind, variables, predictors, model, weighted, filters } = key.requirement;
  return {
    kind,
    dataset,
    weighted: weighted ?? true,
    ...variables,
    ...(filters ? { filters } : {}),
    ...(kind === "regression"
      ? { model: model ?? "ols", predictors: (predictors ?? []).map((variable) => ({ variable, as: "numeric" as const })) }
      : {}),
  } as AnalysisSpec;
}

function correctAnswer(question: Question, key: AnswerKey, dataset: string): Answer {
  switch (key.type) {
    case "numeric":
      return { type: "numeric", value: key.value };
    case "choice":
      return { type: "choice", optionId: key.optionId };
    case "analysis":
      return { type: "analysis", spec: specFor(key, dataset) };
    case "text":
      return { type: "text", text: pick(WRITTEN) };
  }
}

/** A mistake of the kind students actually make. */
function wrongAnswer(question: Question, key: AnswerKey, dataset: string): Answer {
  switch (key.type) {
    case "numeric": {
      const slip = pick(["proportion", "rounding", "other", "blank"]);
      const step = Math.max(key.tolerance, Math.abs(key.value) * 0.01, 0.01);
      const round = (x: number) => Number(x.toPrecision(4));
      if (slip === "blank") return { type: "numeric", value: null };
      if (slip === "proportion") return { type: "numeric", value: round(key.value / 100) };
      return { type: "numeric", value: round(key.value + step * (slip === "rounding" ? 2 : 15)) };
    }
    case "choice": {
      const others = question.type === "choice" ? question.options.filter((option) => option.id !== key.optionId) : [];
      return { type: "choice", optionId: others.length ? pick(others).id : null };
    }
    case "analysis": {
      const spec = specFor(key, dataset);
      if (spec.kind === "crosstab" && random() < 0.7) return { type: "analysis", spec: { ...spec, row: spec.col, col: spec.row } };
      if (random() < 0.5) return { type: "analysis", spec: { ...spec, weighted: !spec.weighted } };
      return { type: "analysis", spec: null };
    }
    case "text":
      return { type: "text", text: random() < 0.3 ? "" : pick(WRITTEN) };
  }
}

async function main() {
  const db = await getDb();
  const now = Date.now();
  const at = (days: number) => new Date(now + days * DAY);

  // Deleting the accounts also deletes their courses, assignments, enrolments and submissions.
  await db.delete(users).where(inArray(users.email, [DEMO_EMAILS.instructor, ...STUDENTS.map((student) => student.email)]));

  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const createdAt = at(-45);
  const instructor: Actor = { id: newId(), role: "instructor" };
  const students = STUDENTS.map((student) => ({ ...student, id: newId(), role: "student" as const }));
  await db.insert(users).values([
    { ...instructor, name: "Dr. Morgan Ellis", email: DEMO_EMAILS.instructor, passwordHash, createdAt },
    ...students.map(({ id, role, name, email }) => ({ id, role, name, email, passwordHash, createdAt })),
  ]);

  const library = listLabTemplates();
  const templates = library.length > 0 ? library.map((lab) => getLabTemplate(lab.id)!) : [getLabTemplate("sample-orientation")!];
  const courseId = newId();
  const joinCode = newJoinCode();
  await db.insert(courses).values({
    id: courseId,
    instructorId: instructor.id,
    title: "POLS 201: Research Methods",
    term: "Spring 2027",
    datasetId: DEFAULT_DATASET_ID,
    joinCode,
    createdAt,
  });
  await db.insert(enrollments).values(students.map((student) => ({ id: newId(), courseId, studentId: student.id, createdAt })));

  // Up to three finished labs, then one that is open now, then drafts. A single lab is used for both.
  const finished = Math.min(3, Math.max(1, templates.length - 1));
  const plan = templates.length === 1 ? [templates[0], templates[0]] : templates;
  const ids: string[] = [];
  for (const [index, template] of plan.entries()) {
    const { id } = await createAssignmentFromTemplate(db, instructor, courseId, template.id, new Date(createdAt.getTime() + index));
    ids.push(id);
    if (index > finished) continue; // stays a draft
    const dueAt = index < finished ? at(-7 * (finished - index)) : at(6);
    dueAt.setHours(23, 59, 0, 0);
    const settings: AssignmentSettings = {
      title: templates.length === 1 && index === 1 ? `${template.title} (again)` : template.title,
      description: template.description,
      dueAt: dueAt.toISOString(),
      maxAttempts: 3,
      lockAfterDue: false,
      revealAnswers: "after_due",
    };
    await updateAssignmentSettings(db, instructor, id, settings, createdAt);
    await publishAssignment(db, instructor, id, createdAt);

    const answersFor = (skill: number): Answers =>
      Object.fromEntries(
        questionsOf(template.content).map((question) => {
          const key = template.keys[question.id];
          return [question.id, random() < skill ? correctAnswer(question, key, template.dataset) : wrongAnswer(question, key, template.dataset)];
        }),
      );

    if (index === finished) {
      // Open now: a few early birds, and one student half-way through.
      for (const student of students.filter((s) => s.skill > 0.9)) {
        await submitAttempt(db, student, id, { attempt: 1, answers: answersFor(student.skill) }, at(-random()));
      }
      const [first, second] = Object.entries(answersFor(1));
      await saveDraft(db, students[0], id, { attempt: 1, answers: Object.fromEntries([first, second].filter(Boolean)) }, at(-0.1));
      continue;
    }

    for (const student of students) {
      if (student.skips?.includes(index)) continue;
      const late = student.late && index % 2 === 0;
      const first = new Date(dueAt.getTime() + (late ? 1 + random() * 30 : -3 - random() * 90) * 3_600_000);
      await submitAttempt(db, student, id, { attempt: 1, answers: answersFor(student.skill - 0.1) }, first);
      if (!late && random() < 0.45) {
        const second = new Date(Math.min(first.getTime() + 3_600_000, dueAt.getTime() - 60_000));
        await submitAttempt(db, student, id, { attempt: 2, answers: answersFor(student.skill + 0.1) }, second);
      }
    }

    // Written answers are graded for the older labs. In the newest finished lab about half still wait.
    const rows = (await listSubmissions(db, instructor, id)).students;
    for (const [i, row] of rows.entries()) {
      if (index === finished - 1 && i % 2 === 0) continue;
      const skill = students.find((student) => student.id === row.student.id)!.skill;
      for (const submissionId of row.needsGrading) {
        for (const question of questionsOf(template.content)) {
          if (question.type !== "text") continue;
          const share = skill > 0.85 ? 1 : skill > 0.6 ? 0.75 : 0.5;
          const manualScore = Math.round(question.points * share * 2) / 2;
          const comment = share === 1 ? "Clear and accurate. Nice work." : "Good start. Quote the percentages you are comparing.";
          await gradeQuestion(db, instructor, submissionId, { questionId: question.id, manualScore, comment });
        }
      }
    }
  }

  console.log(`
Demo data is ready (${process.env.DATABASE_URL ?? "file:./.data/polilab.db"}).

  Course      POLS 201: Research Methods (join code ${joinCode}), ${students.length} students, ${ids.length} assignments
  Instructor  ${DEMO_EMAILS.instructor}
  Student     ${DEMO_EMAILS.student}
  Password    ${DEMO_PASSWORD}   (every demo account)

Set DEMO_MODE=1 to show one-click demo sign-in on /login.
`);
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error);
    process.exit(1);
  },
);
