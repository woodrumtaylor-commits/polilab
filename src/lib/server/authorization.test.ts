import { beforeEach, describe, expect, it } from "vitest";
import { hashPassword } from "@/lib/auth/password";
import { createSession, getSessionUser } from "@/lib/auth/session";
import { eq } from "drizzle-orm";
import { users } from "@/lib/db/schema";
import { sampleLab } from "@/lib/labs/templates/sample";
import type { Actor } from "./access";
import { authenticate, changePassword } from "./accounts";
import * as A from "./assignments";
import * as C from "./courses";
import { findJoinableCourse, joinCourse, listStudentCourses } from "./enrollment";
import * as G from "./grading";
import { deleteSavedAnalysis, listSavedAnalyses, saveAnalysis } from "./saved";
import * as S from "./student";
import { enrol, later, perfect, settings, T0, world } from "./test-helpers";

type World = Awaited<ReturnType<typeof world>>;
let w: World;
let submissionId: string;
beforeEach(async () => {
  w = await world();
  await S.submitAttempt(w.db, w.ann, w.labId, { attempt: 1, answers: perfect() }, T0);
  submissionId = (await G.listSubmissions(w.db, w.alice, w.labId)).students.find((row) => row.student.id === w.ann.id)!.best!.submissionId;
});

/** Every function an instructor uses on an existing record. */
const instructorCalls: [string, (w: World, actor: Actor, submissionId: string) => Promise<unknown>][] = [
  ["updateCourse", (w, a) => C.updateCourse(w.db, a, w.courseA.id, { title: "Hacked" })],
  ["setCourseArchived", (w, a) => C.setCourseArchived(w.db, a, w.courseA.id, true)],
  ["regenerateJoinCode", (w, a) => C.regenerateJoinCode(w.db, a, w.courseA.id)],
  ["getCourseOverview", (w, a) => C.getCourseOverview(w.db, a, w.courseA.id)],
  ["getRoster", (w, a) => C.getRoster(w.db, a, w.courseA.id)],
  ["removeStudent", (w, a) => C.removeStudent(w.db, a, w.courseA.id, w.ann.id)],
  ["setTemporaryPassword", (w, a) => C.setTemporaryPassword(w.db, a, w.courseA.id, w.ann.id)],
  ["createAssignmentFromTemplate", (w, a) => A.createAssignmentFromTemplate(w.db, a, w.courseA.id, sampleLab.id)],
  ["createBlankAssignment", (w, a) => A.createBlankAssignment(w.db, a, w.courseA.id)],
  ["listAssignments", (w, a) => A.listAssignments(w.db, a, w.courseA.id)],
  ["reorderAssignments", (w, a) => A.reorderAssignments(w.db, a, w.courseA.id, [w.labId])],
  ["getAssignmentForEditing", (w, a) => A.getAssignmentForEditing(w.db, a, w.labId)],
  ["updateAssignmentSettings", (w, a) => A.updateAssignmentSettings(w.db, a, w.labId, settings({ title: "Hacked" }))],
  ["updateAssignmentContent", (w, a) => A.updateAssignmentContent(w.db, a, w.labId, { content: sampleLab.content, keys: sampleLab.keys })],
  // Allowed only on an untouched draft, which this lab is not; ownership is checked first either way.
  ["setAssignmentDataset", (w, a) =>
    A.setAssignmentDataset(w.db, a, w.labId, "mini").catch((e) => { if (a !== w.alice || e.code !== "conflict") throw e; })],
  ["publishAssignment", (w, a) => A.publishAssignment(w.db, a, w.labId)],
  ["unpublishAssignment", (w, a) => A.unpublishAssignment(w.db, a, w.labId)],
  ["deleteAssignment", (w, a) => A.deleteAssignment(w.db, a, w.labId, { deleteWork: true })],
  ["listSubmissions", (w, a) => G.listSubmissions(w.db, a, w.labId)],
  ["getItemAnalysis", (w, a) => G.getItemAnalysis(w.db, a, w.labId)],
  ["getSubmission", (w, a, id) => G.getSubmission(w.db, a, id)],
  ["gradeQuestion", (w, a, id) => G.gradeQuestion(w.db, a, id, { questionId: "q4", manualScore: 2 })],
  ["getGradebook", (w, a) => G.getGradebook(w.db, a, w.courseA.id)],
  ["getGradebookCsv", (w, a) => G.getGradebookCsv(w.db, a, w.courseA.id)],
];

describe("instructor functions", () => {
  it.each(instructorCalls)("%s refuses another instructor, students, and a student posing with the owner's rights", async (_, call) => {
    await expect(call(w, w.bob, submissionId)).rejects.toMatchObject({ code: "not_found" });
    await expect(call(w, w.ann, submissionId)).rejects.toMatchObject({ code: "forbidden" });
    await expect(call(w, w.cal, submissionId)).rejects.toMatchObject({ code: "forbidden" });
    // Nothing changed for the owner.
    const { course, assignments } = await C.getCourseOverview(w.db, w.alice, w.courseA.id);
    expect(course).toMatchObject({ title: "Course A", archived: false, studentCount: 2, joinCode: w.courseA.joinCode });
    expect(assignments).toHaveLength(1);
    expect(assignments[0]).toMatchObject({ title: "Lab 1", status: "published", submittedCount: 1, awaitingGrading: 1 });
    // The owner may.
    await expect(call(w, w.alice, submissionId)).resolves.not.toThrow();
  });
  it("lists only one's own courses", async () => {
    expect((await C.listInstructorCourses(w.db, w.bob)).map((course) => course.id)).toEqual([w.courseB.id]);
    await expect(C.listInstructorCourses(w.db, w.ann)).rejects.toMatchObject({ code: "forbidden" });
    await expect(C.createCourse(w.db, w.ann, { title: "Mine" })).rejects.toMatchObject({ code: "forbidden" });
  });
  it("cannot reach another course's student or assignment through one's own course", async () => {
    await expect(C.removeStudent(w.db, w.bob, w.courseB.id, w.ann.id)).rejects.toMatchObject({ code: "not_found" });
    await expect(C.setTemporaryPassword(w.db, w.bob, w.courseB.id, w.ann.id)).rejects.toMatchObject({ code: "not_found" });
    await expect(A.reorderAssignments(w.db, w.bob, w.courseB.id, [w.labId])).rejects.toMatchObject({ code: "conflict" });
  });
  it("cannot see a student's unsubmitted draft", async () => {
    await S.saveDraft(w.db, w.ben, w.labId, { attempt: 1, answers: perfect() }, T0);
    const row = await w.db.query.submissions.findFirst({ where: (t, { eq }) => eq(t.studentId, w.ben.id) });
    await expect(G.getSubmission(w.db, w.alice, row!.id)).rejects.toMatchObject({ code: "not_found" });
    await expect(G.gradeQuestion(w.db, w.alice, row!.id, { questionId: "q4", manualScore: 1 })).rejects.toMatchObject({ code: "not_found" });
  });
});

describe("student functions", () => {
  const studentCalls: [string, (w: World, actor: Actor) => Promise<unknown>][] = [
    ["listStudentAssignments", (w, a) => S.listStudentAssignments(w.db, a, w.courseA.id, T0)],
    ["openAssignment", (w, a) => S.openAssignment(w.db, a, w.labId, T0)],
    ["saveDraft", (w, a) => S.saveDraft(w.db, a, w.labId, { attempt: 1, answers: {} }, T0)],
    ["submitAttempt", (w, a) => S.submitAttempt(w.db, a, w.labId, { attempt: 1, answers: {} }, T0)],
  ];
  it.each(studentCalls)("%s refuses students who are not enrolled, and instructors", async (_, call) => {
    await expect(call(w, w.cal)).rejects.toMatchObject({ code: "not_found" });
    await expect(call(w, w.alice)).rejects.toMatchObject({ code: "forbidden" });
    await expect(call(w, w.ben)).resolves.toBeDefined();
  });
  it("shows drafts of assignments to nobody but the instructor", async () => {
    await A.unpublishAssignment(w.db, w.alice, w.labId);
    for (const [, call] of studentCalls.slice(1)) await expect(call(w, w.ben)).rejects.toMatchObject({ code: "not_found" });
    expect((await S.listStudentAssignments(w.db, w.ben, w.courseA.id)).assignments).toEqual([]);
  });
  it("loses access when removed from the course", async () => {
    await C.removeStudent(w.db, w.alice, w.courseA.id, w.ann.id);
    await expect(S.openAssignment(w.db, w.ann, w.labId)).rejects.toMatchObject({ code: "not_found" });
    expect((await A.listAssignments(w.db, w.alice, w.courseA.id))[0]).toMatchObject({ submittedCount: 0, studentCount: 1 });
    // Work is kept and comes back on rejoining.
    await joinCourse(w.db, w.ann, w.courseA.joinCode);
    expect((await S.openAssignment(w.db, w.ann, w.labId)).attempts).toHaveLength(1);
  });
  it("never receives keys, explanations, the rubric or someone else's work", async () => {
    const secrets = /1500|no built-in order|Compares column percentages|far more likely|"requirement"|"keys"|rubric/;
    const annView = await S.openAssignment(w.db, w.ann, w.labId, T0);
    const { q1, ...rest } = annView.attempts[0].answers; // Ann's own answer to q1 is 1500
    expect(q1).toEqual({ type: "numeric", value: 1500 });
    expect(JSON.stringify({ ...annView, attempts: [{ ...annView.attempts[0], answers: rest }] })).not.toMatch(secrets);

    const benView = JSON.stringify(await S.openAssignment(w.db, w.ben, w.labId, T0));
    expect(benView).not.toMatch(secrets);
    expect(benView).not.toContain("Democrats approve more");
    expect(JSON.stringify(await S.listStudentAssignments(w.db, w.ben, w.courseA.id))).not.toMatch(secrets);
    expect(JSON.stringify(await S.listStudentToDo(w.db, w.ben))).not.toMatch(secrets);
  });
});

describe("joining", () => {
  it("lets a student join by code, once", async () => {
    await joinCourse(w.db, w.cal, ` ${w.courseA.joinCode.toLowerCase()} `);
    await joinCourse(w.db, w.cal, w.courseA.joinCode);
    expect((await listStudentCourses(w.db, w.cal)).map((c) => c.title).sort()).toEqual(["Course A", "Course B"]);
    await expect(joinCourse(w.db, w.bob, w.courseA.joinCode)).rejects.toMatchObject({ code: "forbidden" });
    await expect(joinCourse(w.db, w.cal, "")).rejects.toMatchObject({ code: "not_found" });
    await expect(joinCourse(w.db, w.cal, { evil: true })).rejects.toMatchObject({ code: "not_found" });
  });
  it("stops accepting an old code or an archived course", async () => {
    const code = await C.regenerateJoinCode(w.db, w.alice, w.courseA.id);
    expect(code).toMatch(/^[A-HJKMNP-Z2-9]{7}$/);
    expect(await findJoinableCourse(w.db, w.courseA.joinCode)).toBeNull();
    expect(await findJoinableCourse(w.db, code)).toMatchObject({ title: "Course A", instructorName: "Alice Teacher" });
    await C.setCourseArchived(w.db, w.alice, w.courseA.id, true);
    expect(await findJoinableCourse(w.db, code)).toBeNull();
    await expect(S.saveDraft(w.db, w.ben, w.labId, { attempt: 1, answers: {} })).rejects.toThrow(/archived/);
    expect((await S.openAssignment(w.db, w.ann, w.labId)).attempts).toHaveLength(1);
  });
});

describe("temporary passwords", () => {
  it("replaces the password, signs the student out and asks for a new one", async () => {
    await w.db.update(users).set({ passwordHash: await hashPassword("old-password") }).where(eq(users.id, w.ann.id));
    const session = await createSession(w.db, w.ann.id);
    const temporary = await C.setTemporaryPassword(w.db, w.alice, w.courseA.id, w.ann.id);
    expect(await getSessionUser(w.db, session.token)).toBeNull();
    await expect(authenticate(w.db, { email: w.ann.email, password: "old-password" }, "ip")).rejects.toThrow();
    expect(await authenticate(w.db, { email: w.ann.email, password: temporary }, "ip")).toMatchObject({ mustChangePassword: true });
    await changePassword(w.db, w.ann, { currentPassword: temporary, newPassword: "brand-new-one" });
    expect(await authenticate(w.db, { email: w.ann.email, password: "brand-new-one" }, "ip")).toMatchObject({ mustChangePassword: false });
  });
});

describe("saved analyses", () => {
  it("are private to their owner", async () => {
    const spec = { kind: "describe", dataset: "mini", weighted: true, variable: "party" };
    const mine = await saveAnalysis(w.db, w.ann, { title: "Party", spec });
    expect(await listSavedAnalyses(w.db, w.ann)).toMatchObject([{ title: "Party", spec }]);
    expect(await listSavedAnalyses(w.db, w.ben)).toEqual([]);
    await expect(deleteSavedAnalysis(w.db, w.ben, mine.id)).rejects.toMatchObject({ code: "not_found" });
    await deleteSavedAnalysis(w.db, w.ann, mine.id);
    expect(await listSavedAnalyses(w.db, w.ann)).toEqual([]);
    await expect(saveAnalysis(w.db, w.ann, { title: "x", spec: { kind: "describe" } })).rejects.toMatchObject({ code: "invalid" });
  });
});

it("does not carry late flags between attempts of different students", async () => {
  await enrol(w.db, w.courseA.id, w.cal);
  await A.updateAssignmentSettings(w.db, w.alice, w.labId, settings({ dueAt: later(1).toISOString() }));
  await S.submitAttempt(w.db, w.cal, w.labId, { attempt: 1, answers: perfect() }, later(2));
  const rows = (await G.listSubmissions(w.db, w.alice, w.labId)).students;
  expect(rows.map((row) => [row.student.name, row.best?.late ?? null])).toEqual([
    ["Ann Student", false],
    ["Ben Student", null],
    ["Cal Student", true],
  ]);
});
