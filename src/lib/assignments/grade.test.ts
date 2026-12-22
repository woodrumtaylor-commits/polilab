import { describe, expect, it } from "vitest";
import type { AnalysisSpec } from "@/lib/stats/types";
import {
  applyManualGrade,
  attemptsNeedingGrading,
  bestAttempt,
  canRevealAnswers,
  gradeSubmission,
  regradeSubmission,
  studentAttempt,
  studentContent,
  submitBlock,
  type AttemptRules,
} from "./grade";
import type { AnalysisRequirement, Answer, AnswerKey, AssignmentContent, Question } from "./types";

const one = (question: Omit<Question, "id" | "prompt">): AssignmentContent => ({
  sections: [{ id: "s", title: "", questions: [{ id: "q", prompt: "p", ...question } as Question] }],
});

function grade(type: Question["type"], key: AnswerKey, answer: unknown, points = 2) {
  const content = one({ type, points, ...(type === "choice" ? { options: [{ id: "a", text: "A" }, { id: "b", text: "B" }] } : {}) } as never);
  return gradeSubmission(content, { q: key }, { q: answer as Answer }).questions.q;
}

describe("numeric questions", () => {
  const key: AnswerKey = { type: "numeric", value: 45.3, tolerance: 0.1 };
  const numeric = (value: unknown, k: AnswerKey = key) => grade("numeric", k, { type: "numeric", value });

  it.each([45.3, 45.2, 45.4, 45.25])("accepts %s within the tolerance, edges included", (value) => {
    expect(numeric(value)).toMatchObject({ autoScore: 2, correct: true });
    expect(numeric(value).feedback).toBeUndefined();
  });
  it("rejects a value just outside", () => {
    expect(numeric(45.401)).toMatchObject({ autoScore: 0, correct: false, feedback: expect.stringContaining("rounding") });
    expect(numeric(45.8).feedback).toContain("rounding");
    expect(numeric(45.81).feedback).toBeUndefined();
  });
  it("hints at percentage / proportion mix-ups in both directions", () => {
    expect(numeric(0.453).feedback).toContain("proportion");
    expect(numeric(0.45).feedback).toContain("proportion");
    expect(numeric(45, { type: "numeric", value: 0.45, tolerance: 0.005 }).feedback).toContain("proportion");
  });
  it("hints at a wrong sign", () => {
    expect(numeric(-45.3).feedback).toContain("sign");
  });
  it.each([null, undefined, NaN, Infinity, "45.3", {}])("treats %s as no answer", (value) => {
    expect(numeric(value)).toMatchObject({ autoScore: 0, correct: false });
  });
  it("handles exact keys and zero", () => {
    expect(numeric(1500, { type: "numeric", value: 1500, tolerance: 0 }).correct).toBe(true);
    expect(numeric(1501, { type: "numeric", value: 1500, tolerance: 0 }).correct).toBe(false);
    expect(numeric(0, { type: "numeric", value: 0, tolerance: 0 }).correct).toBe(true);
    expect(numeric(0.1 + 0.2, { type: "numeric", value: 0.3, tolerance: 0 }).correct).toBe(true);
    expect(numeric(0.001, { type: "numeric", value: 0, tolerance: 0 }).correct).toBe(false);
  });
  it("never puts the key in the feedback", () => {
    for (const value of [45.5, 0.453, 4530, -45.3, 12]) expect(numeric(value).feedback ?? "").not.toContain("45.3");
  });
});

describe("choice and text questions", () => {
  it("needs an exact option", () => {
    const key: AnswerKey = { type: "choice", optionId: "a" };
    expect(grade("choice", key, { type: "choice", optionId: "a" })).toMatchObject({ autoScore: 2, correct: true });
    expect(grade("choice", key, { type: "choice", optionId: "b" })).toMatchObject({ autoScore: 0, correct: false });
    expect(grade("choice", key, { type: "choice", optionId: null }).correct).toBe(false);
  });
  it("leaves written answers to the instructor, but scores blank ones 0", () => {
    expect(grade("text", { type: "text" }, { type: "text", text: "Because" })).toMatchObject({ autoScore: null, correct: null });
    expect(grade("text", { type: "text" }, { type: "text", text: "  " })).toMatchObject({ autoScore: 0, correct: false });
  });
  it("ignores an answer whose type does not match the question", () => {
    expect(grade("numeric", { type: "numeric", value: 0, tolerance: 9 }, { type: "text", text: "0", value: 0 }).autoScore).toBe(0);
    expect(grade("choice", { type: "choice", optionId: "a" }, { type: "numeric", optionId: "a" }).autoScore).toBe(0);
    expect(grade("numeric", { type: "numeric", value: 1, tolerance: 0 }, "1").autoScore).toBe(0);
  });
  it("sends a question with a missing or mismatched key to the instructor", () => {
    expect(grade("numeric", { type: "choice", optionId: "a" }, { type: "numeric", value: 1 }).autoScore).toBeNull();
  });
});

describe("analysis questions", () => {
  const crosstab: AnalysisSpec = { kind: "crosstab", dataset: "d", weighted: true, row: "vote", col: "party" };
  const need = (requirement: Partial<AnalysisRequirement>, spec: unknown) =>
    grade(
      "analysis",
      { type: "analysis", requirement: { kind: "crosstab", variables: { row: "vote", col: "party" }, ...requirement } },
      { type: "analysis", spec },
    );

  it("gives full credit when the listed properties match, and ignores the others", () => {
    expect(need({}, crosstab)).toMatchObject({ autoScore: 2, correct: true });
    expect(need({}, { ...crosstab, weighted: false, control: "age", filters: [{ variable: "age", min: 18 }] }).correct).toBe(true);
  });
  it("gives half credit for swapped rows and columns, with the convention", () => {
    const result = need({}, { ...crosstab, row: "party", col: "vote" });
    expect(result).toMatchObject({ autoScore: 1, correct: false });
    expect(result.feedback).toMatch(/dependent variable goes in the rows/);
  });
  it("gives half credit for a wrong weights setting", () => {
    expect(need({ weighted: true }, { ...crosstab, weighted: false })).toMatchObject({ autoScore: 1, feedback: expect.stringContaining("weights") });
    expect(need({ weighted: false }, crosstab).autoScore).toBe(1);
  });
  it("gives nothing for two problems at once", () => {
    const result = need({ weighted: true }, { ...crosstab, weighted: false, row: "party", col: "vote" });
    expect(result.autoScore).toBe(0);
    expect(result.feedback).toMatch(/swapped.*weights/);
  });
  it("names the kind of mistake without giving the answer", () => {
    const wrongKind = need({}, { kind: "describe", dataset: "d", weighted: true, variable: "vote" });
    expect(wrongKind).toMatchObject({ autoScore: 0, feedback: expect.stringContaining("different type of analysis") });
    expect(wrongKind.feedback).not.toContain("crosstab");
    const wrongVariable = need({}, { ...crosstab, col: "gender" });
    expect(wrongVariable).toMatchObject({ autoScore: 0, feedback: expect.stringContaining("variables") });
    expect(wrongVariable.feedback).not.toContain("party");
    expect(need({}, { ...crosstab, row: "party", col: "gender" }).autoScore).toBe(0);
  });
  it("checks control variables", () => {
    const requirement = { variables: { row: "vote", col: "party", control: "gender" } };
    expect(need(requirement, { ...crosstab, control: "gender" }).correct).toBe(true);
    expect(need(requirement, crosstab)).toMatchObject({ autoScore: 0, feedback: expect.stringContaining("control") });
    expect(need(requirement, { ...crosstab, row: "party", col: "vote" }).autoScore).toBe(0);
  });
  it("compares filters exactly, in any order", () => {
    const filters = [{ variable: "age", min: 18, max: 29 }, { variable: "party", in: [2, 1] }];
    expect(need({ filters }, { ...crosstab, filters: [{ variable: "party", in: [1, 2] }, { variable: "age", max: 29, min: 18 }] }).correct).toBe(true);
    expect(need({ filters }, { ...crosstab, filters: [filters[0]] })).toMatchObject({ autoScore: 0, feedback: expect.stringContaining("filters") });
    expect(need({ filters: [] }, crosstab).correct).toBe(true);
    expect(need({ filters: [] }, { ...crosstab, filters }).correct).toBe(false);
  });
  it("checks regressions: outcome, set of predictors, model", () => {
    const requirement = { kind: "regression" as const, variables: { outcome: "therm" }, predictors: ["age", "party"], model: "ols" as const };
    const spec = {
      kind: "regression", dataset: "d", weighted: true, model: "ols", outcome: "therm",
      predictors: [{ variable: "party", as: "categorical" }, { variable: "age", as: "numeric" }],
    };
    expect(need(requirement, spec).correct).toBe(true);
    expect(need(requirement, { ...spec, predictors: [spec.predictors[0]] }).feedback).toContain("predictors");
    expect(need(requirement, { ...spec, predictors: [...spec.predictors, { variable: "educ", as: "numeric" }] }).autoScore).toBe(0);
    expect(need(requirement, { ...spec, model: "logit" }).autoScore).toBe(0);
    expect(need(requirement, { ...spec, outcome: "vote" }).autoScore).toBe(0);
  });
  it("treats a correlation as symmetric", () => {
    const requirement = { kind: "correlation" as const, variables: { x: "age", y: "therm" } };
    expect(need(requirement, { kind: "correlation", dataset: "d", weighted: true, x: "therm", y: "age" }).correct).toBe(true);
    expect(need(requirement, { kind: "correlation", dataset: "d", weighted: true, x: "age", y: "age" }).correct).toBe(false);
  });
  it.each([null, "crosstab", [], { predictors: "x" }, { kind: "regression", predictors: 3 }, { kind: "constructor" }])("survives a malformed spec: %j", (spec) => {
    expect(need({}, spec)).toMatchObject({ autoScore: 0, correct: false });
  });
});

const lab: AssignmentContent = {
  sections: [
    { id: "s1", title: "One", questions: [{ id: "a", type: "numeric", prompt: "", points: 0.1 }, { id: "b", type: "text", prompt: "", points: 3 }] },
    { id: "s2", title: "Two", questions: [{ id: "c", type: "numeric", prompt: "", points: 0.2 }] },
  ],
};
const labKeys: Record<string, AnswerKey> = {
  a: { type: "numeric", value: 1, tolerance: 0, explanation: "because" },
  b: { type: "text", rubric: "SECRET RUBRIC", sampleAnswer: "sample" },
  c: { type: "numeric", value: 2, tolerance: 0 },
};
const labAnswers: Record<string, Answer> = {
  a: { type: "numeric", value: 1 },
  b: { type: "text", text: "hello" },
  c: { type: "numeric", value: 2 },
};

describe("totals and manual grading", () => {
  it("adds up points and pending questions, ignoring unknown ids", () => {
    const result = gradeSubmission(lab, labKeys, { ...labAnswers, zzz: { type: "numeric", value: 1 } });
    expect(result).toMatchObject({ score: 0.3, maxScore: 3.3, pendingManual: 1 });
    expect(Object.keys(result.questions)).toEqual(["a", "b", "c"]);
  });
  it("scores an empty submission 0 with nothing pending", () => {
    expect(gradeSubmission(lab, labKeys, {})).toMatchObject({ score: 0, maxScore: 3.3, pendingManual: 0 });
  });
  it("is not confused by ids that exist on every object", () => {
    const content = one({ type: "numeric", points: 1 });
    content.sections[0].questions[0].id = "constructor";
    expect(gradeSubmission(content, {}, {}).questions.constructor).toMatchObject({ autoScore: 0 });
  });
  it("applies, changes and removes a manual score", () => {
    const before = gradeSubmission(lab, labKeys, labAnswers);
    const graded = applyManualGrade(before, "b", { manualScore: 2, comment: " Good start " });
    expect(graded).toMatchObject({ score: 2.3, pendingManual: 0 });
    expect(graded.questions.b).toMatchObject({ manualScore: 2, correct: false, comment: "Good start" });
    expect(before.score).toBe(0.3); // the input is not modified
    expect(applyManualGrade(graded, "b", { manualScore: 3 }).questions.b).toMatchObject({ correct: true, comment: "Good start" });
    const undone = applyManualGrade(graded, "b", { manualScore: null, comment: "" });
    expect(undone).toMatchObject({ score: 0.3, pendingManual: 1 });
    expect(undone.questions.b).toMatchObject({ correct: null });
    expect(undone.questions.b.comment).toBeUndefined();
  });
  it("lets the instructor overrule the automatic score, including down to 0", () => {
    const result = applyManualGrade(gradeSubmission(lab, labKeys, labAnswers), "a", { manualScore: 0 });
    expect(result.score).toBe(0.2);
    expect(result.questions.a.correct).toBe(false);
    expect(applyManualGrade(result, "a", { manualScore: null }).questions.a.correct).toBe(true);
  });
  it.each([-1, 3.01, NaN, Infinity])("refuses a score of %s", (manualScore) => {
    expect(() => applyManualGrade(gradeSubmission(lab, labKeys, labAnswers), "b", { manualScore })).toThrow(RangeError);
  });
  it("refuses unknown questions", () => {
    expect(() => applyManualGrade(gradeSubmission(lab, labKeys, labAnswers), "toString", { manualScore: 0 })).toThrow(RangeError);
  });
  it("keeps manual work when regrading with a new key, and caps it at the new points", () => {
    const old = applyManualGrade(gradeSubmission(lab, labKeys, labAnswers), "b", { manualScore: 3, comment: "Nice" });
    const content = structuredClone(lab);
    content.sections[0].questions[1].points = 2;
    const result = regradeSubmission(content, { ...labKeys, a: { type: "numeric", value: 9, tolerance: 0 } }, labAnswers, old);
    expect(result).toMatchObject({ score: 2.2, maxScore: 2.3, pendingManual: 0 });
    expect(result.questions.b).toMatchObject({ manualScore: 2, comment: "Nice" });
  });
});

describe("attempts", () => {
  it("picks the highest score, then the latest", () => {
    expect(bestAttempt([])).toBeNull();
    expect(bestAttempt([{ attempt: 1, score: 5 }, { attempt: 2, score: 3 }])?.attempt).toBe(1);
    expect(bestAttempt([{ attempt: 1, score: 5 }, { attempt: 3, score: 5 }, { attempt: 2, score: 5 }])?.attempt).toBe(3);
    expect(bestAttempt([{ attempt: 1, score: 0 }, { attempt: 2, score: 0 }])?.attempt).toBe(2);
  });
  it("asks the instructor only for grading that can matter", () => {
    const pending = gradeSubmission(lab, labKeys, labAnswers); // 0.3 now, up to 3.3
    const low = gradeSubmission(lab, labKeys, { b: labAnswers.b }); // 0 now, up to 3
    const graded = applyManualGrade(pending, "b", { manualScore: 3 }); // 3.3
    const item = (attempt: number, result: typeof pending) => ({ attempt, score: result.score, result });
    expect(attemptsNeedingGrading([item(1, low), item(2, pending)]).map((a) => a.attempt)).toEqual([1, 2]);
    expect(attemptsNeedingGrading([item(1, low), item(2, graded)])).toEqual([]);
  });
});

describe("due dates and reveal policy", () => {
  const due = "2027-02-01T00:00:00.000Z";
  const before = new Date("2027-01-31T23:59:59Z");
  const after = new Date("2027-02-01T00:00:01Z");
  const rules = (overrides: Partial<AttemptRules>): AttemptRules => ({
    dueAt: due, maxAttempts: 2, lockAfterDue: false, revealAnswers: "after_due", ...overrides,
  });

  it("never reveals before the student has submitted, even past due", () => {
    for (const revealAnswers of ["after_due", "after_submit", "never"] as const) {
      expect(canRevealAnswers(rules({ revealAnswers }), 0, after)).toBe(false);
    }
  });
  it("never", () => {
    expect(canRevealAnswers(rules({ revealAnswers: "never" }), 2, after)).toBe(false);
  });
  it("after_due", () => {
    expect(canRevealAnswers(rules({}), 2, before)).toBe(false);
    expect(canRevealAnswers(rules({}), 1, after)).toBe(true);
    expect(canRevealAnswers(rules({}), 1, new Date(due))).toBe(false);
    expect(canRevealAnswers(rules({ dueAt: null }), 1, after)).toBe(false);
    expect(canRevealAnswers(rules({ dueAt: null }), 2, after)).toBe(true);
    expect(canRevealAnswers(rules({ dueAt: null, maxAttempts: null }), 9, after)).toBe(false);
  });
  it("after_submit", () => {
    const policy = { revealAnswers: "after_submit" } as const;
    expect(canRevealAnswers(rules(policy), 1, before)).toBe(false); // one attempt left
    expect(canRevealAnswers(rules(policy), 2, before)).toBe(true);
    expect(canRevealAnswers(rules(policy), 1, after)).toBe(true);
    expect(canRevealAnswers(rules({ ...policy, maxAttempts: null }), 1, before)).toBe(true);
  });
  it("decides who may still submit", () => {
    expect(submitBlock(rules({}), 0, before)).toBeNull();
    expect(submitBlock(rules({}), 2, before)).toBe("no_attempts_left");
    expect(submitBlock(rules({}), 0, after)).toBeNull(); // late first submission
    expect(submitBlock(rules({}), 1, after)).toBe("answers_released");
    expect(submitBlock(rules({ revealAnswers: "never" }), 1, after)).toBeNull();
    expect(submitBlock(rules({ lockAfterDue: true }), 0, after)).toBe("locked");
    expect(submitBlock(rules({ lockAfterDue: true }), 0, new Date(due))).toBeNull(); // exactly on time
    expect(submitBlock(rules({ dueAt: null, maxAttempts: null, lockAfterDue: true }), 99, after)).toBeNull();
  });
});

describe("student-safe views", () => {
  it("copies only known fields of the content", () => {
    const dirty = structuredClone(lab) as unknown as { sections: { questions: Record<string, unknown>[]; notes?: string }[] };
    dirty.sections[0].questions[0].answer = "LEAK";
    dirty.sections[0].notes = "LEAK";
    expect(JSON.stringify(studentContent(dirty as unknown as AssignmentContent))).not.toContain("LEAK");
    expect(studentContent(lab)).toEqual(lab);
  });
  const submission = { attempt: 1, submittedAt: new Date(0), late: false, answers: labAnswers, result: gradeSubmission(lab, labKeys, labAnswers) };
  it("shows results but no keys while answers are hidden", () => {
    const view = studentAttempt(lab, labKeys, submission, false);
    expect(view.revealed).toBeNull();
    expect(view.questions.a).toMatchObject({ correct: true, score: 0.1 });
    expect(view.questions.b).toMatchObject({ correct: null, score: null });
    expect(JSON.stringify(view)).not.toMatch(/because|sample|SECRET/);
  });
  it("shows answers and explanations, but never the rubric, once revealed", () => {
    const view = studentAttempt(lab, labKeys, submission, true);
    expect(view.revealed).toMatchObject({ a: { value: 1, explanation: "because" }, b: { sampleAnswer: "sample" } });
    expect(JSON.stringify(view)).not.toContain("SECRET");
  });
});
