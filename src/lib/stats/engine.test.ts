import { describe, expect, it } from "vitest";
import { isAnalysisError, runAnalysis, type AnalysisErrorCode, type AnalysisResult, type AnalysisSpec } from ".";
import { cycle, makeDataset } from "./test-dataset";

type Input<S = AnalysisSpec> = S extends AnalysisSpec ? Omit<S, "dataset" | "weighted"> & { weighted?: boolean } : never;
const run = <K extends AnalysisSpec["kind"]>(data: ReturnType<typeof makeDataset>, spec: Input & { kind: K }) =>
  runAnalysis(data, { dataset: "test", weighted: false, ...spec } as AnalysisSpec) as Extract<AnalysisResult, { kind: K }>;
const errorOf = (action: () => unknown): { code: AnalysisErrorCode; message: string } => {
  try {
    action();
  } catch (error) {
    if (isAnalysisError(error)) return { code: error.code, message: error.message };
    throw error;
  }
  throw new Error("expected an AnalysisError");
};
const codes = (result: AnalysisResult) => result.warnings.map((warning) => warning.code);

const N = 120;
const data = makeDataset(
  {
    party: { data: cycle([1, 2, 3], N), labels: { 1: "Dem", 2: "Rep", 3: "Ind", 4: "Other" } },
    sex: { data: cycle([1, 1, 2, 2, 1], N), labels: { 1: "Man", 2: "Woman" } },
    scale: { data: cycle([1, 2, 3, 4, 3, 2, 5], N), level: "ordinal", labels: { 1: "a", 2: "b", 3: "c", 4: "d", 5: "e" } },
    voted: { data: cycle([0, 1, 1, 0, 1, 1, 1], N), labels: { 0: "No", 1: "Yes" }, wave: "post" },
    age: { data: Array.from({ length: N }, (_, i) => 18 + ((i * 37) % 70)) },
    ageTwice: { data: Array.from({ length: N }, (_, i) => 5 + 2 * (18 + ((i * 37) % 70))) },
    same: { data: cycle([7], N) },
    allMissing: { data: cycle([NaN], N) },
    someMissing: { data: cycle([1, NaN, 3, 4], N) },
    separated: { data: Array.from({ length: N }, (_, i) => (18 + ((i * 37) % 70) > 50 ? 1 : 0)), labels: { 0: "Low", 1: "High" } },
    demOnly: { data: Array.from({ length: N }, (_, i) => (i % 3 === 0 && i % 2 === 0 ? 1 : 0)), labels: { 0: "No", 1: "Yes" } },
  },
  { w: cycle([1, 2, 0.5, 0, NaN, 1.5], N), wPost: cycle([1, NaN, 3, 2], N) },
);

describe("sample accounting", () => {
  it("counts total, eligible, valid and missing rows", () => {
    const { sample } = run(data, { kind: "describe", variable: "someMissing", filters: [{ variable: "party", in: [1, 2] }] });
    expect(sample).toMatchObject({ nTotal: 120, nEligible: 80, nValid: 60, nMissing: 20, weighted: false, weightName: null });
    expect(sample.effectiveN).toBeUndefined();
  });
  it("drops rows without a positive weight and reports the effective n", () => {
    const { sample } = run(data, { kind: "describe", variable: "age", weighted: true });
    expect(sample).toMatchObject({ nTotal: 120, nEligible: 80, nValid: 80, weightName: "w" });
    expect(sample.effectiveN).toBeCloseTo(5 ** 2 / (1 + 4 + 0.25 + 2.25) * 20, 10);
  });
  it("uses the post-election weight when only a filter is from the post wave", () => {
    const { sample } = run(data, { kind: "describe", variable: "age", weighted: true, filters: [{ variable: "voted", in: [1] }] });
    expect(sample.weightName).toBe("wPost");
  });
  it("ignores spec.weighted when the dataset has no weights", () => {
    const plain = makeDataset({ x: { data: [1, 2, 3, 4] } });
    const result = run(plain, { kind: "describe", variable: "x", weighted: true });
    expect(result.sample).toMatchObject({ weighted: false, weightName: null, nEligible: 4 });
  });
  it("combines two filters and drops rows missing on a filter variable", () => {
    const { sample } = run(data, { kind: "describe", variable: "age", filters: [{ variable: "someMissing", min: 3 }, { variable: "someMissing", max: 3 }] });
    expect(sample.nEligible).toBe(30);
  });
});

describe("errors students can act on", () => {
  const cases: [string, Input, AnalysisErrorCode, RegExp][] = [
    ["all missing", { kind: "describe", variable: "allMissing" }, "NO_DATA", /No respondents have an answer/],
    ["filters remove everything", { kind: "describe", variable: "age", filters: [{ variable: "age", min: 500 }] }, "NO_DATA", /match your filters/],
    ["an empty list of codes", { kind: "describe", variable: "age", filters: [{ variable: "party", in: [] }] }, "NO_DATA", /match your filters/],
    ["unknown variable", { kind: "describe", variable: "nope" }, "INVALID_SPEC", /nope/],
    ["unknown filter variable", { kind: "describe", variable: "age", filters: [{ variable: "nope", in: [1] }] }, "INVALID_SPEC", /nope/],
    ["row equals column", { kind: "crosstab", row: "party", col: "party" }, "INVALID_SPEC", /twice/],
    ["control equals column", { kind: "crosstab", row: "sex", col: "party", control: "party" }, "INVALID_SPEC", /twice/],
    ["interval column with many values", { kind: "crosstab", row: "sex", col: "age" }, "TOO_MANY_CATEGORIES", /too many different values/],
    ["mean of a nominal variable", { kind: "means", outcome: "party", group: "sex" }, "WRONG_LEVEL", /crosstab/],
    ["mean of a two-category variable not coded 0/1", { kind: "means", outcome: "sex", group: "party" }, "WRONG_LEVEL", /crosstab/],
    ["constant outcome", { kind: "means", outcome: "same", group: "sex" }, "CONSTANT", /same value/],
    ["correlation with a nominal variable", { kind: "correlation", x: "party", y: "age" }, "WRONG_LEVEL", /unordered/],
    ["correlation with a constant", { kind: "correlation", x: "same", y: "age" }, "CONSTANT", /same value/],
    ["no predictors", { kind: "regression", model: "ols", outcome: "age", predictors: [] }, "INVALID_SPEC", /at least one predictor/],
    ["outcome as predictor", { kind: "regression", model: "ols", outcome: "age", predictors: [{ variable: "age", as: "numeric" }] }, "INVALID_SPEC", /cannot also be a predictor/],
    ["predictor twice", { kind: "regression", model: "ols", outcome: "age", predictors: [{ variable: "scale", as: "numeric" }, { variable: "scale", as: "categorical" }] }, "INVALID_SPEC", /twice/],
    ["nominal predictor as a number", { kind: "regression", model: "ols", outcome: "age", predictors: [{ variable: "party", as: "numeric" }] }, "WRONG_LEVEL", /categorical/],
    ["perfect collinearity", { kind: "regression", model: "ols", outcome: "scale", predictors: [{ variable: "age", as: "numeric" }, { variable: "ageTwice", as: "numeric" }] }, "SINGULAR", /ageTwice/],
    ["perfect collinearity in a logit", { kind: "regression", model: "logit", outcome: "voted", predictors: [{ variable: "age", as: "numeric" }, { variable: "ageTwice", as: "numeric" }] }, "SINGULAR", /ageTwice/],
    ["constant predictor", { kind: "regression", model: "ols", outcome: "age", predictors: [{ variable: "party", as: "categorical" }], filters: [{ variable: "party", in: [1] }] }, "CONSTANT", /filter/],
    ["reference category without cases", { kind: "regression", model: "ols", outcome: "age", predictors: [{ variable: "party", as: "categorical", reference: 4 }] }, "INVALID_SPEC", /Other/],
    ["more coefficients than cases", { kind: "regression", model: "ols", outcome: "age", predictors: [{ variable: "scale", as: "numeric" }, { variable: "sex", as: "categorical" }], filters: [{ variable: "age", max: 19 }] }, "NO_DATA", /cases are left/],
    ["logit without an event", { kind: "regression", model: "logit", outcome: "party", predictors: [{ variable: "age", as: "numeric" }] }, "INVALID_SPEC", /Choose which category/],
    ["logit of a number", { kind: "regression", model: "logit", outcome: "age", predictors: [{ variable: "scale", as: "numeric" }] }, "WRONG_LEVEL", /linear regression/],
    ["event that never happens", { kind: "regression", model: "logit", outcome: "party", event: [4], predictors: [{ variable: "age", as: "numeric" }] }, "CONSTANT", /No case/],
  ];
  it.each(cases)("%s", (_, spec, code, message) => {
    const error = errorOf(() => run(data, spec));
    expect(error.code).toBe(code);
    expect(error.message).toMatch(message);
  });
  it("another dataset's spec", () => {
    expect(errorOf(() => runAnalysis(data, { dataset: "other", kind: "describe", variable: "age", weighted: false })).code).toBe("INVALID_SPEC");
  });
});

describe("describe", () => {
  it("drops empty categories with a warning, and reports ties in the mode", () => {
    const result = run(data, { kind: "describe", variable: "party" });
    expect(result.frequencies!.map((row) => row.label)).toEqual(["Dem", "Rep", "Ind"]);
    expect(result.mode!.length).toBe(3);
    expect(result.median).toBeUndefined();
    expect(result.frequencies![0].cumulativePercent).toBeUndefined();
    expect(codes(result)).toEqual(["EMPTY_CATEGORY"]);
  });
  it("finds the median category of an ordinal variable", () => {
    expect(run(data, { kind: "describe", variable: "scale" }).median).toMatchObject({ code: 3 });
  });
  it("handles a constant interval variable", () => {
    const result = run(data, { kind: "describe", variable: "same" });
    expect(result.summary).toMatchObject({ mean: 7, sd: 0, se: 0, ciLow: 7, ciHigh: 7, min: 7, median: 7, max: 7 });
    expect(result.histogram).toEqual([{ x0: 6.5, x1: 7.5, n: 120, percent: 100 }]);
  });
  it("gives NaN, not zero, for the spread of a single case", () => {
    const one = makeDataset({ x: { data: [3, NaN] } }, { w: [2, 1] });
    for (const weighted of [false, true]) {
      const { summary, warnings } = run(one, { kind: "describe", variable: "x", weighted });
      expect(summary).toMatchObject({ n: 1, mean: 3, sd: NaN, se: NaN, ciLow: NaN, median: 3 });
      expect(warnings[0].code).toBe("SMALL_GROUP");
    }
  });
  it("keeps the interval within 0 to 100 percent", () => {
    const rare = makeDataset({ x: { data: [1, ...cycle([0], 60)], labels: { 0: "no", 1: "yes" } } });
    const [no, yes] = run(rare, { kind: "describe", variable: "x" }).frequencies!;
    expect(yes.ciLow).toBe(0);
    expect(no.ciHigh).toBe(100);
  });

  const bins = (values: number[]) => run(makeDataset({ x: { data: values } }), { kind: "describe", variable: "x" }).histogram!;
  it.each([
    ["few integers", [0, 0, 1, 2, 5]],
    ["multiples of ten", [0, 10, 20, 50, 100]],
    ["wide integers", Array.from({ length: 200 }, (_, i) => 18 + (i % 73))],
    ["decimals", Array.from({ length: 200 }, (_, i) => -3 + (i * 0.7317) % 11)],
    ["tiny numbers", Array.from({ length: 200 }, (_, i) => 1e-6 * i)],
    ["large numbers", Array.from({ length: 200 }, (_, i) => 1e6 + 12345 * i)],
    ["26 spread-out integers", Array.from({ length: 26 }, (_, i) => i * i)],
    ["two distant integers", [0, 1, 1000]],
  ])("histogram covers every value: %s", (_, values) => {
    const result = bins(values);
    expect(result.length).toBeLessThanOrEqual(25);
    expect(result.reduce((sum, bin) => sum + bin.n, 0)).toBe(values.length);
    expect(result.reduce((sum, bin) => sum + bin.percent, 0)).toBeCloseTo(100, 9);
    result.forEach((bin, i) => {
      const last = i === result.length - 1;
      if (!last) expect(result[i + 1].x0).toBe(bin.x1);
      expect(bin.n).toBe(values.filter((v) => v >= bin.x0 && (last ? v <= bin.x1 : v < bin.x1)).length);
    });
  });
  it("uses one bar per value for small integer scales", () => {
    expect(bins([0, 1, 1, 3]).map((bin) => bin.n)).toEqual([1, 2, 0, 1]);
  });
});

describe("crosstab", () => {
  it("has no test when only one column has cases", () => {
    const { table } = run(data, { kind: "crosstab", row: "sex", col: "party", filters: [{ variable: "party", in: [1] }] });
    expect(table.colCats).toHaveLength(1);
    expect(table.test).toBeNull();
    expect(table.cramersV).toBeNull();
  });
  it("percentages and margins add up", () => {
    const { table } = run(data, { kind: "crosstab", row: "scale", col: "party", weighted: true });
    const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
    table.colCats.forEach((_, c) => expect(sum(table.colPercent.map((row) => row[c]))).toBeCloseTo(100, 9));
    table.rowPercent.forEach((row) => expect(sum(row)).toBeCloseTo(100, 9));
    expect(sum(table.totalPercent.flat())).toBeCloseTo(100, 9);
    expect(sum(table.weightedCounts.flat())).toBeCloseTo(table.n, 9);
    expect(sum(table.counts.flat())).toBe(table.n);
    expect(sum(table.rowTotals.map((t) => t.weightedN))).toBeCloseTo(table.n, 9);
  });
  it("warns when expected counts are small, and does not crash when the weighted test is undefined", () => {
    const sparse = makeDataset(
      { a: { data: cycle([1, 2, 3, 4], 12), labels: { 1: "a", 2: "b", 3: "c", 4: "d" } }, b: { data: cycle([1, 2, 3, 4], 12), labels: { 1: "a", 2: "b", 3: "c", 4: "d" } } },
      { w: cycle([1, 2, 1.5], 12) },
    );
    expect(codes(run(sparse, { kind: "crosstab", row: "a", col: "b" }))).toContain("SMALL_EXPECTED_COUNTS");
    const weighted = run(sparse, { kind: "crosstab", row: "a", col: "b", weighted: true });
    expect(weighted.table.test).toBeNull();
    expect(weighted.warnings.some((warning) => /significance test/.test(warning.message))).toBe(true);
  });
});

describe("means", () => {
  it("has no test for a single group", () => {
    const { table } = run(data, { kind: "means", outcome: "age", group: "party", filters: [{ variable: "party", in: [2] }] });
    expect(table).toMatchObject({ test: null, etaSquared: null });
    expect(table.groups).toHaveLength(1);
    expect(table.difference).toBeUndefined();
  });
  it("reports the difference as second minus first, with a statistic of the same sign", () => {
    for (const weighted of [false, true]) {
      const { table } = run(data, { kind: "means", outcome: "age", group: "sex", weighted });
      const { difference, test, groups } = table;
      expect(difference!.between).toEqual([1, 2]);
      expect(difference!.estimate).toBeCloseTo(groups[1].mean - groups[0].mean, 10);
      expect(test!.statistic).toBeCloseTo(difference!.estimate / difference!.se, 10);
    }
  });
  it("has no test when a group of two has one case, or nothing varies within groups", () => {
    const tiny = makeDataset({ y: { data: [1, 2, 3, 9] }, flat: { data: [1, 1, 1, 9] }, g: { data: [1, 1, 1, 2], labels: { 1: "a", 2: "b" } } });
    expect(run(tiny, { kind: "means", outcome: "y", group: "g" }).table.test).toBeNull();
    expect(run(tiny, { kind: "means", outcome: "flat", group: "g" }).table).toMatchObject({ test: null, etaSquared: 1 });
  });
  it("allows a 0/1 outcome and flags an ordinal one", () => {
    expect(codes(run(data, { kind: "means", outcome: "voted", group: "sex" }))).toEqual([]);
    expect(codes(run(data, { kind: "means", outcome: "scale", group: "sex" }))).toEqual(["ORDINAL_AS_NUMERIC"]);
  });
});

describe("correlation points", () => {
  const big = (values: (i: number) => number, n = 5000) => Array.from({ length: n }, (_, i) => values(i));
  it("raw with row labels for small data", () => {
    const states = makeDataset({ x: { data: [1, 2, NaN, 4] }, y: { data: [2, 1, 3, 9] } }, {}, ["Ohio", "Iowa", "Utah", "Maine"]);
    expect(run(states, { kind: "correlation", x: "x", y: "y" }).points).toEqual({ mode: "raw", x: [1, 2, 4], y: [2, 1, 9], labels: ["Ohio", "Iowa", "Maine"] });
  });
  it("cells for large data with few values", () => {
    const large = makeDataset({ x: { data: big((i) => i % 5) }, y: { data: big((i) => (i * 7) % 11) } });
    const { points } = run(large, { kind: "correlation", x: "x", y: "y" });
    if (points.mode !== "cells") throw new Error(points.mode);
    expect(points.cells.reduce((sum, cell) => sum + cell.n, 0)).toBe(5000);
  });
  it("a repeatable sample for large continuous data", () => {
    const large = makeDataset({ x: { data: big((i) => Math.sin(i)) }, y: { data: big((i) => Math.cos(3 * i)) } });
    const first = run(large, { kind: "correlation", x: "x", y: "y" }).points;
    if (first.mode !== "sample") throw new Error(first.mode);
    expect(first.x).toHaveLength(1500);
    expect(first.sampledFrom).toBe(5000);
    expect(run(large, { kind: "correlation", x: "x", y: "y" }).points).toEqual(first);
  });
  it("stays finite in r for a perfect relationship", () => {
    expect(run(data, { kind: "correlation", x: "age", y: "ageTwice" }).r).toBeCloseTo(1, 12);
  });
});

describe("regression", () => {
  it("labels dummies against the reference and keeps code order", () => {
    const result = run(data, { kind: "regression", model: "ols", outcome: "age", predictors: [{ variable: "party", as: "categorical", reference: 2 }, { variable: "scale", as: "numeric" }] });
    expect(result.coefficients.map(({ term, label }) => [term, label])).toEqual([
      ["(Intercept)", "Intercept"], ["party:1", "party: Dem (vs. Rep)"], ["party:3", "party: Ind (vs. Rep)"], ["scale", "scale"],
    ]);
    expect(codes(result)).toEqual(["EMPTY_CATEGORY", "ORDINAL_AS_NUMERIC"]);
  });
  it("omits the classical F test when weighted", () => {
    const { fit, seType, statisticType } = run(data, { kind: "regression", model: "ols", outcome: "age", weighted: true, predictors: [{ variable: "sex", as: "categorical" }] });
    expect(fit.fStatistic).toBeUndefined();
    expect([seType, statisticType]).toEqual(["linearization", "t"]);
  });
  it.each([false, true])("warns about separation by a number (weighted: %s)", (weighted) => {
    const result = run(data, { kind: "regression", model: "logit", outcome: "separated", weighted, predictors: [{ variable: "age", as: "numeric" }] });
    expect(codes(result)).toContain("SEPARATION");
    expect(result.coefficients.every((c) => Number.isFinite(c.estimate))).toBe(true);
  });
  it("warns about a category in which nobody has the outcome", () => {
    const result = run(data, { kind: "regression", model: "logit", outcome: "demOnly", predictors: [{ variable: "party", as: "categorical" }] });
    const warning = result.warnings.find(({ code }) => code === "SEPARATION")!;
    expect(warning.message).toMatch(/"Rep".*"Ind"/);
  });
  it("does not warn about an ordinary logit", () => {
    expect(codes(run(data, { kind: "regression", model: "logit", outcome: "voted", predictors: [{ variable: "age", as: "numeric" }, { variable: "sex", as: "categorical" }] }))).toEqual([]);
  });
  it("logit with one dummy reproduces the group percentages", () => {
    const result = run(data, { kind: "regression", model: "logit", outcome: "voted", predictors: [{ variable: "sex", as: "categorical" }] });
    const { colPercent } = run(data, { kind: "crosstab", row: "voted", col: "sex" }).table;
    expect(100 * result.predictedChanges![0].probabilityFrom).toBeCloseTo(colPercent[1][0], 8);
    expect(100 * result.predictedChanges![0].probabilityTo).toBeCloseTo(colPercent[1][1], 8);
  });
});
