import { describe, expect, it } from "vitest";
import { submissions } from "@/lib/db/schema";
import { sampleLab } from "@/lib/labs/templates/sample";
import {
  createAssignmentFromTemplate,
  createBlankAssignment,
  deleteAssignment,
  getAssignmentForEditing,
  listAssignments,
  publishAssignment,
  reorderAssignments,
  setAssignmentDataset,
  unpublishAssignment,
  updateAssignmentContent,
  updateAssignmentSettings,
} from "./assignments";
import { DATASETS } from "@/lib/data/registry";
import { createCourse, getRoster } from "./courses";
import { getGradebook, getGradebookCsv, getItemAnalysis, getSubmission, gradeQuestion, listSubmissions } from "./grading";
import { listStudentAssignments, listStudentToDo, openAssignment, saveDraft, submitAttempt } from "./student";
import { addUser, enrol, later, perfect, settings, T0, world } from "./test-helpers";

describe("doing an assignment", () => {
  it("saves a draft, submits it, and starts the next attempt", async () => {
    const { db, ann, courseA, labId } = await world();
    const status = async () => (await listStudentAssignments(db, ann, courseA.id, T0)).assignments[0];
    expect(await status()).toMatchObject({ status: "not_started", bestScore: null, attemptsUsed: 0, maxScore: 6 });

    await saveDraft(db, ann, labId, { attempt: 1, answers: { q1: { type: "numeric", value: 12 } } }, T0);
    await saveDraft(db, ann, labId, { attempt: 1, answers: perfect() }, later(1));
    const open = await openAssignment(db, ann, labId, later(1));
    expect(open).toMatchObject({ currentAttempt: 1, draft: { answers: perfect(), savedAt: later(1).toISOString() }, attempts: [], blocked: null });
    expect(await db.$count(submissions)).toBe(1);
    expect(await status()).toMatchObject({ status: "in_progress" });

    const view = await submitAttempt(db, ann, labId, { attempt: 1, answers: perfect() }, later(2));
    expect(view).toMatchObject({ currentAttempt: 2, draft: null, attemptsUsed: 1, bestAttempt: 1 });
    expect(view.attempts[0]).toMatchObject({ score: 4, maxScore: 6, pendingManual: 1, late: false, revealed: null });
    expect(view.attempts[0].questions.q1.correct).toBe(true);
    expect(await status()).toMatchObject({ status: "submitted", bestScore: 4, pendingManual: 1, hasDraft: false });

    await saveDraft(db, ann, labId, { attempt: 2, answers: {} }, later(3));
    expect(await status()).toMatchObject({ status: "submitted", hasDraft: true, attemptsUsed: 1 });
  });

  it("does not let a late autosave or a double click touch submitted work", async () => {
    const { db, ann, labId } = await world({ maxAttempts: 2 });
    const submit = () => submitAttempt(db, ann, labId, { attempt: 1, answers: perfect() }, T0);
    const outcomes = await Promise.allSettled([submit(), submit(), submit()]);
    expect(outcomes.filter((o) => o.status === "fulfilled")).toHaveLength(1);
    for (const o of outcomes) if (o.status === "rejected") expect(o.reason).toMatchObject({ code: "conflict" });
    await expect(saveDraft(db, ann, labId, { attempt: 1, answers: {} }, T0)).rejects.toMatchObject({ code: "conflict" });
    const view = await openAssignment(db, ann, labId, T0);
    expect(view).toMatchObject({ attemptsUsed: 1, draft: null });
    expect(view.attempts[0].score).toBe(4);
  });

  it("creates one draft when two tabs save first at the same moment", async () => {
    const { db, ann, labId } = await world();
    await Promise.all([1, 2, 3].map((value) => saveDraft(db, ann, labId, { attempt: 1, answers: { q1: { type: "numeric", value } } }, T0)));
    expect(await db.$count(submissions)).toBe(1);
  });

  it("enforces the number of attempts", async () => {
    const { db, ann, labId } = await world({ maxAttempts: 2 });
    await expect(submitAttempt(db, ann, labId, { attempt: 2, answers: {} }, T0)).rejects.toMatchObject({ code: "conflict" });
    await submitAttempt(db, ann, labId, { attempt: 1, answers: {} }, T0);
    const view = await submitAttempt(db, ann, labId, { attempt: 2, answers: {} }, T0);
    expect(view.blocked).toMatch(/all of your attempts/);
    await expect(submitAttempt(db, ann, labId, { attempt: 3, answers: {} }, T0)).rejects.toMatchObject({ code: "forbidden" });
    await expect(saveDraft(db, ann, labId, { attempt: 3, answers: {} }, T0)).rejects.toMatchObject({ code: "forbidden" });
  });

  it("accepts late work once and flags it, then reveals the answers and closes", async () => {
    const { db, ann, ben, courseA, labId } = await world({ dueAt: later(1).toISOString() });
    await submitAttempt(db, ann, labId, { attempt: 1, answers: {} }, later(1)); // exactly on time
    expect((await openAssignment(db, ann, labId, later(1))).attempts[0]).toMatchObject({ late: false, revealed: null });
    const annAfter = await openAssignment(db, ann, labId, later(2));
    expect(annAfter.attempts[0].revealed).toMatchObject({ q1: { value: 1500 }, q4: { type: "text" } });
    expect(annAfter.blocked).toMatch(/answers have been released/);
    await expect(submitAttempt(db, ann, labId, { attempt: 2, answers: perfect() }, later(2))).rejects.toMatchObject({ code: "forbidden" });

    expect(JSON.stringify(await openAssignment(db, ben, labId, later(2)))).not.toContain("1500"); // Ben has not submitted yet
    expect((await listStudentAssignments(db, ben, courseA.id, later(2))).assignments[0]).toMatchObject({ overdue: true, blocked: null });
    const late = await submitAttempt(db, ben, labId, { attempt: 1, answers: perfect() }, later(2));
    expect(late.attempts[0]).toMatchObject({ late: true, score: 4 });
    expect(late.attempts[0].revealed).not.toBeNull();
    expect((await listStudentAssignments(db, ben, courseA.id, later(2))).assignments[0]).toMatchObject({ late: true, overdue: false });
  });

  it("refuses late work when locked", async () => {
    const { db, ann, labId } = await world({ dueAt: later(1).toISOString(), lockAfterDue: true });
    await saveDraft(db, ann, labId, { attempt: 1, answers: {} }, T0);
    await expect(saveDraft(db, ann, labId, { attempt: 1, answers: {} }, later(2))).rejects.toThrow(/no longer accepts/);
    await expect(submitAttempt(db, ann, labId, { attempt: 1, answers: {} }, later(2))).rejects.toThrow(/no longer accepts/);
    expect((await openAssignment(db, ann, labId, later(2))).attempts).toEqual([]);
  });

  it("follows the reveal policy", async () => {
    const immediately = await world({ revealAnswers: "after_submit", maxAttempts: 1 });
    const seen = await submitAttempt(immediately.db, immediately.ann, immediately.labId, { attempt: 1, answers: {} }, T0);
    expect(seen.attempts[0].revealed?.q2).toMatchObject({ optionId: "a" });
    const never = await world({ revealAnswers: "never", maxAttempts: 1, dueAt: later(1).toISOString() });
    await submitAttempt(never.db, never.ann, never.labId, { attempt: 1, answers: {} }, T0);
    expect((await openAssignment(never.db, never.ann, never.labId, later(9))).attempts[0].revealed).toBeNull();
  });

  it("hides the reading in a new assignment, shows it in a lab that needs it, and follows the instructor after that", async () => {
    const { db, alice, ann, courseA } = await world();
    const shown = async (id: string) => (await getAssignmentForEditing(db, alice, id)).settings.showReadings;
    const { id: blank } = await createBlankAssignment(db, alice, courseA.id);
    const { id: copy } = await createAssignmentFromTemplate(db, alice, courseA.id, sampleLab.id);
    const { id: margins } = await createAssignmentFromTemplate(db, alice, courseA.id, "lab-03-samples-and-weights");
    expect([await shown(blank), await shown(copy), await shown(margins)]).toEqual([false, false, true]);

    await publishAssignment(db, alice, copy);
    expect((await openAssignment(db, ann, copy)).showReadings).toBe(false);
    expect((await updateAssignmentSettings(db, alice, copy, settings({ showReadings: true }))).showReadings).toBe(true);
    expect((await openAssignment(db, ann, copy)).showReadings).toBe(true);
    // Every other setting is saved along with it, and saving them again leaves it alone.
    await updateAssignmentSettings(db, alice, copy, settings({ showReadings: true, maxAttempts: 2 }));
    expect((await getAssignmentForEditing(db, alice, copy)).settings).toMatchObject({ showReadings: true, maxAttempts: 2 });
    await updateAssignmentSettings(db, alice, copy, settings());
    expect((await openAssignment(db, ann, copy)).showReadings).toBe(false);
  });

  it("lists what is due soonest first and leaves out finished work", async () => {
    const { db, alice, ann, courseA, labId } = await world({ dueAt: later(5).toISOString() });
    const { id: sooner } = await createAssignmentFromTemplate(db, alice, courseA.id, sampleLab.id);
    await updateAssignmentSettings(db, alice, sooner, settings({ title: "Sooner", dueAt: later(2).toISOString() }));
    await publishAssignment(db, alice, sooner);
    expect((await listStudentToDo(db, ann, T0)).map((item) => item.title)).toEqual(["Sooner", "Lab 1"]);
    await submitAttempt(db, ann, sooner, { attempt: 1, answers: {} }, T0);
    expect((await listStudentToDo(db, ann, T0)).map((item) => item.id)).toEqual([labId]);
  });
});

describe("editing assignments", () => {
  it("copies a template as a draft with its dataset, in order", async () => {
    const { db, alice, courseA, labId } = await world();
    const { id: blank } = await createBlankAssignment(db, alice, courseA.id, { title: "Mine" });
    const { id: copy } = await createAssignmentFromTemplate(db, alice, courseA.id, sampleLab.id);
    expect(await getAssignmentForEditing(db, alice, copy)).toMatchObject({ status: "draft", datasetId: "mini", keys: sampleLab.keys, content: sampleLab.content });
    expect((await listAssignments(db, alice, courseA.id)).map((a) => a.id)).toEqual([labId, blank, copy]);
    await reorderAssignments(db, alice, courseA.id, [copy, labId, blank]);
    expect((await listAssignments(db, alice, courseA.id)).map((a) => a.id)).toEqual([copy, labId, blank]);
    for (const bad of [[copy], [copy, copy, blank], [copy, labId, "nope"]]) {
      await expect(reorderAssignments(db, alice, courseA.id, bad)).rejects.toMatchObject({ code: "conflict" });
    }
    await expect(createAssignmentFromTemplate(db, alice, courseA.id, "nope")).rejects.toMatchObject({ code: "not_found" });
    await expect(publishAssignment(db, alice, blank)).rejects.toThrow(/at least one question/);
  });

  it("ties each assignment to a dataset, changeable only while nobody has started", async () => {
    const { db, alice, ann, courseA, labId } = await world();
    const other = DATASETS.find((dataset) => dataset.id !== "mini")!.id;
    const { id: blank } = await createBlankAssignment(db, alice, courseA.id);
    expect(await getAssignmentForEditing(db, alice, blank)).toMatchObject({ datasetId: "mini", canChangeDataset: true });
    await setAssignmentDataset(db, alice, blank, other);
    expect((await listAssignments(db, alice, courseA.id)).map((a) => a.datasetId)).toEqual(["mini", other]);
    for (const bad of ["nope", "", undefined]) {
      await expect(setAssignmentDataset(db, alice, blank, bad)).rejects.toMatchObject({ code: "invalid" });
    }

    await expect(setAssignmentDataset(db, alice, labId, other)).rejects.toMatchObject({ code: "conflict" }); // published
    await saveDraft(db, ann, labId, { attempt: 1, answers: {} }, T0);
    await unpublishAssignment(db, alice, labId);
    await expect(setAssignmentDataset(db, alice, labId, other)).rejects.toMatchObject({ code: "conflict" }); // a student started
    await publishAssignment(db, alice, labId);
    expect((await openAssignment(db, ann, labId, T0)).datasetId).toBe("mini");
    expect((await listStudentAssignments(db, ann, courseA.id, T0)).assignments[0].datasetId).toBe("mini");
    await expect(createCourse(db, alice, { title: "X", datasetId: "nope" })).rejects.toMatchObject({ code: "invalid" });
  });

  it("regrades submitted work when a key is corrected, keeping manual scores", async () => {
    const { db, alice, ann, ben, labId } = await world();
    await submitAttempt(db, ann, labId, { attempt: 1, answers: perfect() }, T0);
    await submitAttempt(db, ben, labId, { attempt: 1, answers: { q1: { type: "numeric", value: 1600 } } }, T0);
    const id = (await listSubmissions(db, alice, labId)).students[0].best!.submissionId;
    await gradeQuestion(db, alice, id, { questionId: "q4", manualScore: 1.5, comment: "ok" });

    const keys = { ...sampleLab.keys, q1: { type: "numeric" as const, value: 1600, tolerance: 0 } };
    expect(await updateAssignmentContent(db, alice, labId, { content: sampleLab.content, keys })).toEqual({ regraded: 2 });
    const rows = (await listSubmissions(db, alice, labId)).students;
    expect(rows.map((row) => row.best!.score)).toEqual([4.5, 1]); // Ann loses q1 (5.5 -> 4.5); Ben gains it
    expect((await getSubmission(db, alice, id)).result.questions.q4).toMatchObject({ manualScore: 1.5, comment: "ok" });
    expect(await updateAssignmentContent(db, alice, labId, { content: sampleLab.content, keys })).toEqual({ regraded: 0 });
  });

  it("never records work graded against an old key when edits and submissions overlap", async () => {
    const { db, alice, courseA, labId } = await world();
    const students = await Promise.all(Array.from({ length: 12 }, (_, i) => addUser(db, "student", `Student ${i}`)));
    await enrol(db, courseA.id, ...students);
    const keys = { ...sampleLab.keys, q1: { type: "numeric" as const, value: 1600, tolerance: 0 } };
    await Promise.all([
      ...students.slice(0, 6).map((s) => submitAttempt(db, s, labId, { attempt: 1, answers: perfect() }, T0)),
      updateAssignmentContent(db, alice, labId, { content: sampleLab.content, keys }),
      ...students.slice(6).map((s) => submitAttempt(db, s, labId, { attempt: 1, answers: perfect() }, T0)),
    ]);
    const scores = (await listSubmissions(db, alice, labId)).students.flatMap((row) => row.best?.score ?? []);
    expect(scores).toEqual(Array(12).fill(3));
  });

  it("asks before deleting submitted work", async () => {
    const { db, alice, ann, labId } = await world();
    await submitAttempt(db, ann, labId, { attempt: 1, answers: perfect() }, T0);
    await expect(deleteAssignment(db, alice, labId)).rejects.toMatchObject({ code: "conflict" });
    await deleteAssignment(db, alice, labId, { deleteWork: true });
    expect(await db.$count(submissions)).toBe(0);
  });
});

describe("grading by hand", () => {
  it("recomputes totals, moves the best attempt, and shows the comment to the student", async () => {
    const { db, alice, ann, courseA, labId } = await world();
    await submitAttempt(db, ann, labId, { attempt: 1, answers: perfect() }, T0); // 4 + written
    await submitAttempt(db, ann, labId, { attempt: 2, answers: { ...perfect(), q2: { type: "choice", optionId: "b" } } }, T0); // 3 + written
    let row = (await listSubmissions(db, alice, labId)).students[0];
    expect(row).toMatchObject({ attemptsUsed: 2, best: { attempt: 1, score: 4 }, latest: { attempt: 2, score: 3 } });
    expect(row.needsGrading).toHaveLength(2);

    await gradeQuestion(db, alice, row.latest!.submissionId, { questionId: "q4", manualScore: 2, comment: "Clear" });
    row = (await listSubmissions(db, alice, labId)).students[0];
    expect(row.best).toMatchObject({ attempt: 2, score: 5, pendingManual: 0 });
    expect(row.needsGrading).toHaveLength(1); // attempt 1 could still reach 6

    const detail = await getSubmission(db, alice, row.best!.submissionId);
    expect(detail.attempts.map((a) => [a.attempt, a.isBest])).toEqual([[1, false], [2, true]]);
    expect(detail.nextToGrade).toBe(row.needsGrading[0]);
    expect((await openAssignment(db, ann, labId, T0)).attempts[1].questions.q4).toMatchObject({ score: 2, correct: true, comment: "Clear" });
    expect((await getRoster(db, alice, courseA.id)).students[0]).toMatchObject({ submittedCount: 1, averagePercent: (5 / 6) * 100 });
  });
  it("refuses scores outside 0 to the question's points", async () => {
    const { db, alice, ann, labId } = await world();
    await submitAttempt(db, ann, labId, { attempt: 1, answers: perfect() }, T0);
    const id = (await listSubmissions(db, alice, labId)).students[0].best!.submissionId;
    for (const manualScore of [-0.5, 2.5, NaN]) {
      await expect(gradeQuestion(db, alice, id, { questionId: "q4", manualScore })).rejects.toMatchObject({ code: "invalid" });
    }
    await expect(gradeQuestion(db, alice, id, { questionId: "zz", manualScore: 0 })).rejects.toMatchObject({ code: "invalid" });
  });
  it("keeps both changes when two questions are graded at the same moment", async () => {
    const { db, alice, ann, labId } = await world();
    await submitAttempt(db, ann, labId, { attempt: 1, answers: perfect() }, T0);
    const id = (await listSubmissions(db, alice, labId)).students[0].best!.submissionId;
    await Promise.all([
      gradeQuestion(db, alice, id, { questionId: "q4", manualScore: 2 }),
      gradeQuestion(db, alice, id, { questionId: "q1", manualScore: 0 }),
    ]);
    expect((await getSubmission(db, alice, id)).result.score).toBe(5);
  });
});

describe("item analysis and gradebook", () => {
  async function graded() {
    const w = await world({ dueAt: later(1).toISOString() });
    const { db, alice, ann, ben, courseA, labId } = w;
    const dee = await addUser(db, "student", '=Dee "D", Student');
    await enrol(db, courseA.id, dee);
    const { id: second } = await createAssignmentFromTemplate(db, alice, courseA.id, sampleLab.id);
    await updateAssignmentSettings(db, alice, second, settings({ title: 'Lab 2, "hard"', dueAt: later(9).toISOString() }));
    await publishAssignment(db, alice, second);
    await createBlankAssignment(db, alice, courseA.id, { title: "Hidden draft" });

    await submitAttempt(db, ann, labId, { attempt: 1, answers: { ...perfect(), q1: { type: "numeric", value: 15 } } }, T0); // 3
    await submitAttempt(db, ann, labId, { attempt: 2, answers: perfect() }, T0); // 4
    await submitAttempt(db, ben, labId, { attempt: 1, answers: { q1: { type: "numeric", value: 99 }, q2: { type: "choice", optionId: "b" } } }, later(2)); // 0, late
    await submitAttempt(db, ann, second, { attempt: 1, answers: {} }, later(2)); // 0
    const id = (await listSubmissions(db, alice, labId)).students.find((r) => r.student.id === ann.id)!.best!.submissionId;
    await gradeQuestion(db, alice, id, { questionId: "q4", manualScore: 1 }); // Ann: 5 of 6
    return { ...w, dee, second };
  }

  it("counts one best attempt per student", async () => {
    const { db, alice, labId } = await graded();
    const { submittedCount, questions } = await getItemAnalysis(db, alice, labId);
    expect(submittedCount).toBe(2);
    expect(questions[0]).toMatchObject({ answered: 2, percentCorrect: 50, meanScore: 0.5, commonWrong: [{ value: 99, count: 1 }] });
    expect(questions[1].options).toEqual([
      { optionId: "a", text: "Nominal", count: 1, correct: true },
      { optionId: "b", text: "Ordinal", count: 1, correct: false },
      { optionId: "c", text: "Interval", count: 0, correct: false },
    ]);
    expect(questions[2]).toMatchObject({ answered: 1, unanswered: 1, percentCorrect: 50, meanScore: 1 });
    expect(questions[3]).toMatchObject({ pending: 0, meanScore: 0.5, percentCorrect: 0 });
  });

  it("reports points, percents and averages", async () => {
    const { db, alice, ann, ben, dee, courseA, labId, second } = await graded();
    const book = await getGradebook(db, alice, courseA.id, later(3));
    expect(book.assignments.map((a) => [a.id, a.maxScore, a.submittedCount])).toEqual([[labId, 6, 2], [second, 6, 1]]);
    expect(book.assignments[0].averagePercent).toBeCloseTo((500 / 6 + 0) / 2);
    expect(book.totalPossible).toBe(12);
    const row = (id: string) => book.students.find((s) => s.id === id)!;
    expect(row(ann.id).cells[labId]).toMatchObject({ points: 5, maxScore: 6, late: false, pendingManual: 0 });
    expect(row(ann.id)).toMatchObject({ totalPoints: 5 });
    expect(row(ann.id).averagePercent).toBeCloseTo(500 / 6 / 2);
    expect(row(ann.id).percentToDate).toBeCloseTo(500 / 12);
    expect(row(ben.id).cells).toMatchObject({ [labId]: { points: 0, late: true } });
    // Dee submitted nothing: lab 1 is past due and counts as zero, lab 2 is still open.
    expect(row(dee.id)).toMatchObject({ cells: {}, totalPoints: 0, averagePercent: null, percentToDate: 0 });
  });

  it("writes a CSV that is escaped and safe to open in a spreadsheet", async () => {
    const { db, alice, courseA } = await graded();
    const lines = (await getGradebookCsv(db, alice, courseA.id)).split("\r\n");
    expect(lines[0]).toBe('Name,Email,Lab 1 (out of 6),"Lab 2, ""hard"" (out of 6)",Total (out of 12)');
    expect(lines).toContain("Ann Student,ann.student@test.edu,5,0,5");
    expect(lines).toContain("Ben Student,ben.student@test.edu,0,,0");
    expect(lines.find((line) => line.includes("Dee"))).toMatch(/^"'=Dee ""D"", Student",/);
    expect(lines.at(-1)).toBe("");
  });
});
