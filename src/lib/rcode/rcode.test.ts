import { describe, expect, it } from "vitest";
import type { AnalysisSpec } from "@/lib/stats";
import { makeDataset } from "@/lib/stats/test-dataset";
import { generateRCode } from ".";

const data = makeDataset(
  {
    party: { data: [1, 2, 1, 2, 3, 3, 1, 2], labels: { 1: 'The "Dems"', 2: "Rep", 3: "Rep", 4: "Other" } },
    age: { data: [20, 30, 40, 50, 60, 70, 80, 35.5] },
    vote: { data: [0, 1, 1, 0, 1, 0, 1, 1], labels: { 0: "No", 1: "Yes" } },
  },
  { w: [1, 2, 1, 1, 2, 1, 0.5, 1] },
);
const code = (spec: object) => generateRCode({ dataset: "test", weighted: false, ...spec } as AnalysisSpec, data);

describe("generateRCode", () => {
  it("loads the survey package only for weighted analyses", () => {
    expect(code({ kind: "describe", variable: "age" })).not.toContain("survey");
    expect(code({ kind: "describe", variable: "age", weighted: true })).toContain("svydesign(ids = ~1, weights = ~w, data = d)");
  });
  it("reads the file the app serves, or the name given", () => {
    expect(code({ kind: "describe", variable: "age" })).toContain('read.csv("test.csv.gz")');
    expect(generateRCode({ dataset: "test", weighted: false, kind: "describe", variable: "age" }, data, { csvFileName: "x.csv" })).toContain('read.csv("x.csv")');
  });
  it("escapes quotes and keeps repeated labels apart", () => {
    expect(code({ kind: "describe", variable: "party" })).toContain('labels = c("The \\"Dems\\"", "Rep", "Rep (3)", "Other"))');
  });
  it("writes filters as conditions on the codes", () => {
    const script = code({ kind: "describe", variable: "vote", filters: [{ variable: "party", in: [1, 2] }, { variable: "age", min: 30, max: 60 }] });
    expect(script).toContain("d <- subset(d, party %in% c(1, 2) & age >= 30 & age <= 60 & !is.na(vote))");
  });
  it("sets the reference only when it is not the default", () => {
    const spec = (reference?: number) => ({ kind: "regression", model: "ols", outcome: "age", predictors: [{ variable: "party", as: "categorical", reference }] });
    expect(code(spec())).not.toContain("relevel");
    expect(code(spec(1))).not.toContain("relevel");
    expect(code(spec(2))).toContain('relevel(d$party_f, ref = "Rep")');
  });
  it("never throws, even for an incomplete or impossible analysis", () => {
    expect(code({ kind: "crosstab", row: "", col: "party" })).toMatch(/^# /);
    expect(code({ kind: "describe", variable: "age", filters: [{ variable: "age", min: 1000 }] })).toContain("age >= 1000");
    expect(code({ kind: "regression", model: "logit", outcome: "vote", predictors: [] })).toMatch(/^# /);
  });
});
