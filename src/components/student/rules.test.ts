import { describe, expect, it } from "vitest";
import { afterSubmitting, attemptLabel, whenAnswersShow } from "./rules";

const now = new Date("2027-02-01T12:00:00Z");
const before = "2027-02-02T12:00:00Z";
const past = "2027-01-31T12:00:00Z";
const base = { dueAt: before, maxAttempts: 3, lockAfterDue: false, revealAnswers: "after_due" as const, attemptsUsed: 0 };

describe("afterSubmitting", () => {
  it("counts the attempts left", () => {
    const next = afterSubmitting(base, now);
    expect(next.attempts).toContain("2 attempts left");
    expect(next.answers).toContain("after the due date");
    expect(next.final).toBe(false);
  });
  it("warns about the last attempt", () => {
    expect(afterSubmitting({ ...base, attemptsUsed: 2 }, now)).toMatchObject({ attempts: "This is your last attempt.", final: true });
    expect(afterSubmitting({ ...base, maxAttempts: 1 }, now).attempts).toContain("one attempt");
  });
  it("warns that a late submission releases the answers and ends the assignment", () => {
    const next = afterSubmitting({ ...base, dueAt: past }, now);
    expect(next.attempts).toContain("last attempt, because the due date has passed");
    expect(next.answers).toContain("correct answers straight away");
  });
  it("lets a late student try again when answers are never shown", () => {
    const next = afterSubmitting({ ...base, dueAt: past, revealAnswers: "never" }, now);
    expect(next.attempts).toContain("2 attempts left");
    expect(next.answers).toContain("not shown");
  });
  it("shows answers at once for unlimited practice", () => {
    const next = afterSubmitting({ ...base, maxAttempts: null, revealAnswers: "after_submit" }, now);
    expect(next.attempts).toContain("as many times as you like");
    expect(next.answers).toContain("correct answers straight away");
  });
});

it("explains when answers are shown", () => {
  expect(whenAnswersShow({ ...base, dueAt: null })).toContain("used all your attempts");
  expect(whenAnswersShow({ ...base, dueAt: null, maxAttempts: null })).toContain("not shown");
  expect(whenAnswersShow({ ...base, revealAnswers: "after_submit" })).toContain("or after the due date");
});

it("labels attempts", () => {
  expect(attemptLabel(2, 3)).toBe("Attempt 2 of 3");
  expect(attemptLabel(2, null)).toBe("Attempt 2");
});
