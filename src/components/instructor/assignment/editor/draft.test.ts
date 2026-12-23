import { describe, expect, it } from "vitest";
import { canRevealAnswers, submitBlock } from "@/lib/assignments/grade";
import type { AssignmentSettings } from "@/lib/assignments/types";
import { sampleLab } from "@/lib/labs/templates/sample";
import { parseContentAndKeys } from "@/lib/server/schemas";
import {
  draftQuestions,
  findIssues,
  gradingChanges,
  moveItem,
  moveToSection,
  newQuestion,
  newSection,
  parseNumber,
  questionInMessage,
  roundingTrap,
  toDraft,
  toPayload,
  updateQuestion,
  type Payload,
} from "./draft";
import { afterDueSentence, fromLocalInputs, mentionsReading, readingsSentence, readingsSummary, revealSentence, toLocalInputs } from "./settings";

const full: Payload = {
  content: {
    sections: [
      {
        id: "s1",
        title: "One",
        body: "Read *this*.",
        questions: [
          { id: "n", type: "numeric", prompt: "How many?", points: 1.5, unit: "%", decimals: 0, hint: "Look up." },
          { id: "c", type: "choice", prompt: "Which?", points: 0, options: [{ id: "a", text: "A" }, { id: "b", text: "B" }] },
        ],
      },
      { id: "s2", title: "", questions: [{ id: "x", type: "analysis", prompt: "Run it", points: 2 }, { id: "t", type: "text", prompt: "Say it", points: 2 }] },
    ],
  },
  keys: {
    n: { type: "numeric", value: -0.00001, tolerance: 0, explanation: "Because." },
    c: { type: "choice", optionId: "b" },
    x: { type: "analysis", requirement: { kind: "crosstab", variables: { row: "a", col: "b" }, weighted: false, filters: [{ variable: "age", min: 18 }] } },
    t: { type: "text", rubric: "Direction", sampleAnswer: "More" },
  },
};

describe("question drafts", () => {
  it("round-trips every field of every question type", () => {
    for (const payload of [full, { content: sampleLab.content, keys: sampleLab.keys }]) {
      const draft = toDraft(payload);
      expect(findIssues(draft)).toEqual({});
      expect(toPayload(draft)).toEqual(payload);
      expect(parseContentAndKeys(toPayload(draft).content, toPayload(draft).keys)).toEqual(payload);
    }
  });

  it("reports what is missing from new questions, and accepts them once filled in", () => {
    const types = ["numeric", "choice", "analysis", "text"] as const;
    const questions = types.map(newQuestion);
    let draft = [{ ...newSection(), questions }];
    const issues = findIssues(draft);
    expect(Object.keys(issues[questions[0].id])).toEqual(["prompt", "value"]);
    expect(Object.keys(issues[questions[1].id])).toEqual(["prompt", "options", "correct"]);
    expect(Object.keys(issues[questions[2].id])).toEqual(["prompt", "requirement"]);
    expect(Object.keys(issues[questions[3].id])).toEqual(["prompt"]);

    for (const question of questions) draft = updateQuestion(draft, question.id, { prompt: "Q" }) as typeof draft;
    draft = updateQuestion(draft, questions[0].id, { value: "1,500" }) as typeof draft;
    const options = questions[1].options.map((option) => ({ ...option, text: "x" }));
    draft = updateQuestion(draft, questions[1].id, { options, correctId: options[2].id }) as typeof draft;
    draft = updateQuestion(draft, questions[2].id, { requirement: { kind: "describe", variables: { variable: "v" } } }) as typeof draft;
    expect(findIssues(draft)).toEqual({});
    const { content, keys } = toPayload(draft);
    expect(() => parseContentAndKeys(content, keys)).not.toThrow();
    expect(keys[questions[0].id]).toEqual({ type: "numeric", value: 1500, tolerance: 0.1 });
  });

  it("reads numbers strictly", () => {
    expect(["45.3", " 1,500 ", "−0.2", ".5", "1e-7", "12,345,678.9"].map(parseNumber)).toEqual([45.3, 1500, -0.2, 0.5, 1e-7, 12345678.9]);
    expect(["", "45,3", "45%", "1,50", "abc", "Infinity", "0x10"].map(parseNumber)).toEqual(Array(7).fill(null));
  });

  it("warns when correct rounding would be marked wrong", () => {
    const question = { ...newQuestion("numeric"), value: "45.27", decimals: "1", tolerance: "0.01" };
    expect(roundingTrap(question)).toContain("45.3");
    expect(roundingTrap({ ...question, tolerance: "0.05" })).toBeNull();
    expect(roundingTrap({ ...question, decimals: "" })).toBeNull();
  });

  it("moves questions within and between sections without losing any", () => {
    const draft = toDraft(full);
    expect(moveItem([1, 2, 3], 0, -1)).toEqual([1, 2, 3]);
    expect(moveItem([1, 2, 3], 0, 1)).toEqual([2, 1, 3]);
    const moved = moveToSection(draft, "n", "s2");
    expect(draftQuestions(moved).map((question) => question.id)).toEqual(["c", "x", "t", "n"]);
  });

  it("describes what a save changes about grades", () => {
    const wording = toDraft(full);
    expect(gradingChanges(full, toPayload(updateQuestion(wording, "n", { prompt: "New words", explanation: "New" })))).toEqual([]);
    const draft = updateQuestion(updateQuestion(wording, "n", { value: "5" }), "x", { points: "1" });
    draft[0].questions = draft[0].questions.filter((question) => question.id !== "c");
    draft[1].questions.push({ ...newQuestion("text"), prompt: "New" });
    const changes = gradingChanges(full, toPayload(draft));
    expect(changes.map((change) => change.label)).toEqual(["Question 1", "Question 2", "Question 4 (new)", "Question 2 (deleted)"]);
    expect(changes[1].effect).toContain("lowered");
  });

  it("finds the question a server message is about", () => {
    expect(questionInMessage("Question 3 has no answer key.", full)).toBe("x");
    expect(questionInMessage("That text is too long.", full)).toBeNull();
  });
});

describe("settings", () => {
  it("round-trips due dates through the local inputs", () => {
    const { date, time } = toLocalInputs("2027-01-12T04:59:00.000Z");
    expect(fromLocalInputs(date, time)).toBe("2027-01-12T04:59:00.000Z");
    expect(fromLocalInputs("", "23:59")).toBeNull();
  });

  it("says the same as the grading rules", () => {
    const due = "2027-01-01T00:00:00.000Z";
    const before = new Date("2026-12-01");
    const after = new Date("2027-02-01");
    for (const revealAnswers of ["after_due", "after_submit", "never"] as const)
      for (const maxAttempts of [null, 1, 3])
        for (const dueAt of [null, due])
          for (const lockAfterDue of [true, false]) {
            const rules: AssignmentSettings = { title: "", description: "", dueAt, maxAttempts, lockAfterDue, revealAnswers, showReadings: false };
            const said = { ...rules, hasDue: dueAt !== null };
            const sentence = revealSentence(said);
            const ever = canRevealAnswers(rules, maxAttempts ?? 50, after);
            expect(/\bnever\b/.test(sentence)).toBe(!ever);
            expect(sentence.includes("right after submitting") || sentence.includes(" after submitting")).toBe(canRevealAnswers(rules, 1, before));
            if (dueAt) {
              const text = afterDueSentence(said);
              expect(text.includes("nobody")).toBe(submitBlock(rules, 0, after) === "locked");
              if (maxAttempts === 3) expect(text.includes("cannot try again")).toBe(submitBlock(rules, 1, after) === "answers_released");
            }
          }
  });

  it("notices text that sends students to the reading", () => {
    const [first, second] = full.content.sections;
    expect(mentionsReading("", full.content)).toBe(false);
    expect(mentionsReading("Start under **What this shows**.", full.content)).toBe(true);
    expect(mentionsReading("", { sections: [{ ...first, body: "Look under what this shows." }, second] })).toBe(true);
    expect(mentionsReading("", { sections: [first, { ...second, questions: [{ ...second.questions[0], prompt: "Read What this shows, then run it." }] }] })).toBe(true);
    expect(mentionsReading("", { sections: [first, { ...second, questions: [{ ...second.questions[1], hint: "It is in What this shows." }] }] })).toBe(true);
  });

  it("says plainly what hiding the reading does and does not do", () => {
    expect(readingsSummary(true)).toBe("readings shown");
    expect(readingsSummary(false)).toBe("readings hidden");
    expect(readingsSentence(false)).toMatch(/Explore data page still shows/);
    expect(readingsSentence(true)).toMatch(/can answer a question/);
  });
});
