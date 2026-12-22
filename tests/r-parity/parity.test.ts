import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadDatasetFromDir } from "@/lib/data/load-node";
import { generateRCode } from "@/lib/rcode";
import { runAnalysis } from "@/lib/stats";
import { chiSquareUpperP, fUpperP, normalTwoSidedP, tQuantile, tTwoSidedP } from "@/lib/stats/distributions";
import { parityCases } from "./cases";
import { compareWithR } from "./compare";
import analyses from "./reference/analyses.json";
import distributions from "./reference/distributions.json";
import type { Reference } from "./run-r";

const dataset = loadDatasetFromDir(path.join(__dirname, "..", "fixtures", "mini"));
const references = analyses.cases as unknown as Record<string, Reference>;

describe("engine matches R", () => {
  it("has a reference for every case", () => {
    expect(Object.keys(references).sort()).toEqual(parityCases.map(({ id }) => id).sort());
  });

  it.each(parityCases)("$id", ({ id, spec }) => {
    const reference = references[id];
    expect(reference.spec).toEqual(spec);
    const comparison = compareWithR(reference.values, runAnalysis(dataset, spec));
    expect(comparison.failures).toEqual([]);
    expect(comparison.compared).toBeGreaterThan(5);
  });

  it.each(parityCases)("the R code shown for $id is the code that was checked", ({ id, spec }) => {
    // Failing here means the generator changed: regenerate the references (see README.md) so R checks the new code.
    expect(generateRCode(spec, dataset, { csvFileName: "mini.csv" })).toBe(references[id].script);
  });
});

describe("distribution functions match R", () => {
  const check = (actual: number, expected: number, input: string) => {
    if (expected === 0) return expect(actual, input).toBeLessThan(1e-300);
    expect(Math.abs(actual - expected) / Math.abs(expected), `${input}: ${actual} vs R ${expected}`).toBeLessThan(1e-9);
  };

  it("t: two-sided p-values", () => {
    const { t, df, p } = distributions.t;
    p.forEach((expected, i) => check(tTwoSidedP(t[i], df[i]), expected, `t=${t[i]} df=${df[i]}`));
  });
  it("F: upper tail", () => {
    const { f, df1, df2, p } = distributions.f;
    p.forEach((expected, i) => check(fUpperP(f[i], df1[i], df2[i]), expected, `F=${f[i]} df=${df1[i]},${df2[i]}`));
  });
  it("chi-square: upper tail", () => {
    const { x, df, p } = distributions.chisq;
    p.forEach((expected, i) => check(chiSquareUpperP(x[i], df[i]), expected, `x=${x[i]} df=${df[i]}`));
  });
  it("normal: two-sided p-values", () => {
    const { z, p } = distributions.norm;
    p.forEach((expected, i) => check(normalTwoSidedP(z[i]), expected, `z=${z[i]}`));
  });
  it("t quantiles", () => {
    const { p, df, q } = distributions.qt;
    q.forEach((expected, i) => {
      if (expected === 0) expect(tQuantile(p[i], df[i])).toBe(0);
      else check(tQuantile(p[i], df[i]), expected, `p=${p[i]} df=${df[i]}`);
    });
  });
});
