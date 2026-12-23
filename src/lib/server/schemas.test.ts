import { describe, expect, it } from "vitest";
import { sampleLab } from "@/lib/labs/templates/sample";
import { analysisSpecSchema, parse, parseAnswers, parseContentAndKeys, settingsSchema } from "./schemas";
import { settings } from "./test-helpers";

/* eslint-disable @typescript-eslint/no-explicit-any */
const change = (edit: (content: any, keys: any) => void) => {
  const content = structuredClone(sampleLab.content) as any;
  const keys = structuredClone(sampleLab.keys) as any;
  edit(content, keys);
  return () => parseContentAndKeys(content, keys);
};
const q = (content: any, i: number) => content.sections[0].questions[i];

describe("content and keys", () => {
  it("accepts the sample lab unchanged", () => {
    expect(change(() => {})()).toEqual({ content: sampleLab.content, keys: sampleLab.keys });
  });
  it("drops unknown properties, so a key cannot hide in the content", () => {
    const result = change((content) => (q(content, 0).answer = 1500))();
    expect(JSON.stringify(result.content)).not.toContain("1500");
  });
  it.each<[string, (content: any, keys: any) => void, RegExp]>([
    ["duplicate question ids", (c) => (q(c, 1).id = "q1"), /share the id "q1"/],
    ["duplicate section ids", (c) => c.sections.push({ id: "s1", title: "", questions: [] }), /sections share/],
    ["a question without a key", (_, k) => delete k.q2, /Question 2 has no answer key/],
    ["a key without a question", (_, k) => (k.q9 = k.q1), /no such question/],
    ["a key of another type", (_, k) => (k.q1 = { type: "text" }), /numeric question but its key/],
    ["a correct option that does not exist", (_, k) => (k.q2.optionId = "z"), /which option is correct/],
    ["duplicate options", (c) => (q(c, 1).options[1].id = "a"), /two options/],
    ["one option", (c) => (q(c, 1).options.length = 1), /at least two options/],
    ["negative points", (c) => (q(c, 0).points = -1), /negative/],
    ["points that are not a number", (c) => (q(c, 0).points = "2"), /number/],
    ["NaN points", (c) => (q(c, 0).points = NaN), /number/],
    ["a negative tolerance", (_, k) => (k.q1.tolerance = -0.1), /tolerance/],
    ["an infinite key", (_, k) => (k.q1.value = Infinity), /./],
    ["an unknown question type", (c) => (q(c, 0).type = "essay"), /./],
    ["an empty prompt", (c) => (q(c, 0).prompt = "  "), /prompt/],
    ["an unsafe id", (c, k) => { q(c, 0).id = "__proto__"; delete k.q1; }, /Ids may only/],
    ["an unknown analysis kind", (_, k) => (k.q3.requirement.kind = "anova"), /./],
    ["a role the analysis does not have", (_, k) => (k.q3.requirement.variables.outcome = "x"), /no "outcome"/],
    ["predictors on a crosstab", (_, k) => (k.q3.requirement.predictors = ["x"]), /regression/],
    ["sections that are not a list", (c) => (c.sections = {}), /./],
  ])("rejects %s", (_, edit, message) => {
    expect(change(edit)).toThrow(message);
  });
  it.each([null, undefined, "x", 3, []])("rejects %j as content", (content) => {
    expect(() => parseContentAndKeys(content, {})).toThrow();
  });
});

describe("answers", () => {
  const { content } = sampleLab;
  it("keeps only answers that fit a question", () => {
    expect(
      parseAnswers(content, {
        q1: { type: "numeric", value: 3 },
        q2: { type: "choice", optionId: "nope" },
        q4: { type: "numeric", value: 3 },
        zz: { type: "text", text: "x" },
        q3: { type: "analysis", spec: null },
      }),
    ).toEqual({ q1: { type: "numeric", value: 3 }, q3: { type: "analysis", spec: null } });
  });
  it.each([
    { q1: { type: "numeric", value: "3" } },
    { q1: { type: "numeric", value: NaN } },
    { q1: null },
    { q3: { type: "analysis", spec: { kind: "crosstab" } } },
    { q4: { type: "text", text: "x".repeat(20_001) } },
    [],
    null,
  ])("rejects malformed answers (%#)", (raw) => {
    expect(() => parseAnswers(content, raw)).toThrow();
  });
});

describe("other input", () => {
  it("validates settings", () => {
    expect(parse(settingsSchema, settings({ dueAt: "2027-02-01T23:59:00-05:00" })).dueAt).toBe("2027-02-01T23:59:00-05:00");
    for (const bad of [
      { dueAt: "tomorrow" },
      { dueAt: "2027-02-01" },
      { maxAttempts: 0 },
      { maxAttempts: 1.5 },
      { title: " " },
      { revealAnswers: "always" },
      { showReadings: "yes" },
      { showReadings: undefined },
    ]) {
      expect(() => parse(settingsSchema, { ...settings(), ...bad })).toThrow();
    }
    expect(parse(settingsSchema, settings({ showReadings: true })).showReadings).toBe(true);
  });
  it("validates analysis specs", () => {
    const spec = { kind: "regression", dataset: "mini", weighted: true, model: "ols", outcome: "therm", predictors: [{ variable: "age", as: "numeric" }] };
    expect(parse(analysisSpecSchema, spec)).toEqual(spec);
    expect(() => parse(analysisSpecSchema, { ...spec, model: "probit" })).toThrow();
    expect(() => parse(analysisSpecSchema, { ...spec, weighted: "yes" })).toThrow();
  });
});
