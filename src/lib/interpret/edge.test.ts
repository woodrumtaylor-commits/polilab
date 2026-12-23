/** Situations the fixture does not contain, built from cell counts or by hand. */
import { describe, expect, it } from "vitest";
import type { Dataset } from "@/lib/data/dataset";
import { runAnalysis } from "@/lib/stats";
import type { AnalysisSpec, RegressionResult } from "@/lib/stats/types";
import { oddsOfChance, percentPair, pText, roundedPair, toMarkdown, toPlain, variableToken } from "./text";
import { classifyControl } from "./control";
import { interpret } from "./index";
import { groupProbabilities, majorityShare } from "./regression";
import { expectWellFormed, makeDataset } from "./test-helpers";

const yesNo = [{ code: 0, label: "Did not vote" }, { code: 1, label: "Voted" }];
const parties = [{ code: 1, label: "Democrat", tone: "dem" as const }, { code: 2, label: "Republican", tone: "rep" as const }];
const areas = [{ code: 1, label: "City" }, { code: 2, label: "Country" }];

/** Rows of [party, area, votes, people]: `votes` of `people` voted. */
function fromCells(cells: [number, number, number, number][]): Dataset {
  const party: number[] = [], area: number[] = [], vote: number[] = [];
  for (const [p, a, votes, people] of cells) {
    for (let i = 0; i < people; i++) {
      party.push(p);
      area.push(a);
      vote.push(i < votes ? 1 : 0);
    }
  }
  return makeDataset([
    { name: "vote", label: "Turnout", data: vote, values: yesNo },
    { name: "party", label: "Party", data: party, values: parties },
    { name: "area", label: "Area", data: area, values: areas },
  ]);
}

function read(dataset: Dataset, spec: Record<string, unknown>) {
  const result = runAnalysis(dataset, { dataset: "test", weighted: false, ...spec } as unknown as AnalysisSpec);
  const reading = interpret(result, dataset);
  expectWellFormed(reading, JSON.stringify(spec));
  return { result, reading, all: [reading.headline, ...reading.details, ...reading.cautions].join("\n") };
}
const crosstab = { kind: "crosstab", row: "vote", col: "party" };
const means = { kind: "means", outcome: "vote", group: "party" };

describe("controlled comparisons", () => {
  const cases: [string, [number, number, number, number][], RegExp, RegExp | null][] = [
    ["holds", [[1, 1, 300, 500], [2, 1, 200, 500], [1, 2, 300, 500], [2, 2, 200, 500]], /stays about the same/, null],
    ["disappears", [[1, 1, 720, 900], [2, 1, 80, 100], [1, 2, 20, 100], [2, 2, 180, 900]], /largely disappears/, /\*\*spurious\*\*/],
    ["weakens", [[1, 1, 765, 900], [2, 1, 70, 100], [1, 2, 40, 100], [2, 2, 225, 900]], /shrinks but does not disappear/, null],
    ["reverses", [[1, 1, 630, 900], [2, 1, 85, 100], [1, 2, 10, 100], [2, 2, 225, 900]], /reverses when/, /Simpson's paradox/],
    ["interaction", [[1, 1, 400, 500], [2, 1, 150, 500], [1, 2, 260, 500], [2, 2, 240, 500]], /depends on Area: it is 50 percentage points .* but 4 percentage points/, /\*\*interaction\*\*/],
    ["opposite directions", [[1, 1, 400, 500], [2, 1, 150, 500], [1, 2, 200, 500], [2, 2, 300, 500]], /changes direction across Area: Democrats .* but Republicans/, /\*\*interaction\*\*/],
    ["too small", [[1, 1, 300, 500], [2, 1, 200, 500], [1, 2, 8, 12], [2, 2, 3, 10]], /too few categories of Area/, null],
    ["nothing there", [[1, 1, 250, 500], [2, 1, 252, 500], [1, 2, 250, 500], [2, 2, 249, 500]], /too small to tell from chance/, null],
  ];
  for (const [name, cells, headline, detail] of cases) {
    it(name, () => {
      for (const spec of [crosstab, means]) {
        const { reading, all } = read(fromCells(cells), { ...spec, control: "area" });
        expect(reading.headline).toMatch(headline);
        if (detail) expect(all).toMatch(detail);
      }
    });
  }

  it("does not call a noisy change a pattern", () => {
    const layer = (gap: number) => ({ label: "x", gap, se: 8, n1: 60, n2: 60 });
    expect(classifyControl({ overall: 14, overallSe: 5.5, layers: [layer(6), layer(17)], minimum: 5 }).pattern).toBe("holds");
    expect(classifyControl({ overall: 14, overallSe: 5.5, layers: [layer(14), layer(NaN)], minimum: 5 }).pattern).toBe("unclear");
  });
});

describe("crosstab", () => {
  it("says so when groups are exactly equal", () => {
    const { reading } = read(fromCells([[1, 1, 50, 100], [2, 1, 50, 100]]), crosstab);
    expect(reading.headline).toBe("Democrats and Republicans were equally likely to vote: 50% of each group.");
  });
  it("warns that a tiny difference in a huge sample is still tiny", () => {
    const { reading, all } = read(fromCells([[1, 1, 15600, 30000], [2, 1, 15000, 30000]]), crosstab);
    expect(reading.headline).toMatch(/slightly more likely .* a gap of 2 percentage points/);
    expect(all).toMatch(/Statistically significant does not mean large/);
  });
  it("does not treat a large but uncertain gap as a finding", () => {
    const { reading, all } = read(fromCells([[1, 1, 7, 12], [2, 1, 4, 11]]), crosstab);
    expect(reading.headline).toMatch(/no clear evidence/);
    expect(all).toMatch(/Only 23 people are in this analysis/);
    expect(all).toMatch(/does not prove that there is no relationship/);
    expect(all).not.toMatch(/not proof of a cause/);
  });
  it("handles a table with one column", () => {
    const { reading } = read(fromCells([[1, 1, 7, 40]]), crosstab);
    expect(reading.headline).toMatch(/nothing to compare/);
  });
  it("passes over one tiny group when choosing what to feature, and names it", () => {
    const party: number[] = [], vote: number[] = [];
    const add = (code: number, yes: number, n: number) => { for (let i = 0; i < n; i++) { party.push(code); vote.push(i < yes ? 1 : 0); } };
    add(1, 60, 100); add(2, 40, 100); add(3, 5, 5);
    const dataset = makeDataset([
      { name: "vote", label: "Turnout", data: vote, values: yesNo },
      { name: "party", label: "Region", data: party, values: [{ code: 1, label: "North" }, { code: 2, label: "East" }, { code: 3, label: "Islands" }] },
    ]);
    const { reading, all } = read(dataset, crosstab);
    expect(reading.headline).toMatch(/"North" group .* 60% compared with 40%/);
    expect(all).toMatch(/fewer than 30 people in "Islands"\. Numbers for this group/);
  });
  it("features the middle when the ends of an ordered variable hide the pattern", () => {
    const x: number[] = [], vote: number[] = [];
    [20, 80, 22].forEach((yes, c) => { for (let i = 0; i < 100; i++) { x.push(c + 1); vote.push(i < yes ? 1 : 0); } });
    const dataset = makeDataset([
      { name: "vote", label: "Turnout", data: vote, values: yesNo },
      { name: "party", label: "Interest", level: "ordinal", data: x, values: [1, 2, 3].map((code) => ({ code, label: ["Low", "Middle", "High"][code - 1] })) },
    ]);
    const { reading, all } = read(dataset, crosstab);
    expect(reading.headline).toMatch(/"Middle" group .* "Low" group .* 80% compared with 20%/);
    expect(all).toMatch(/did not move steadily in one direction/);
  });
});

describe("labels", () => {
  it("survives long labels, Markdown characters and many states", () => {
    const n = 50;
    const states = Array.from({ length: n }, (_, i) => (i === 0 ? "Alabama" : `State_${i}*`));
    const x = states.map((_, i) => i);
    const y = states.map((_, i) => 40 + i / 3 + ((i * 7) % 11));
    const long = `How much do you agree or disagree with the *following* statement_about [politics] <b>: ${"a very long question ".repeat(8)}`;
    const dataset = makeDataset(
      [
        { name: "x", label: long, data: x, unit: "%", min: 0, max: 100 },
        { name: "y", label: "Turnout_rate", data: y, unit: "%", min: 0, max: 100 },
        { name: "g", label: "Group", data: x.map((v) => v % 3), values: [0, 1, 2].map((code) => ({ code, label: `<${code}*0k_`.repeat(20) })) },
      ],
      { rowLabels: states },
    );
    for (const spec of [
      { kind: "correlation", x: "x", y: "y" },
      { kind: "means", outcome: "y", group: "g" },
      { kind: "describe", variable: "y" },
      { kind: "describe", variable: "g" },
      { kind: "regression", model: "ols", outcome: "y", predictors: [{ variable: "x", as: "numeric" }, { variable: "g", as: "categorical" }] },
    ]) {
      const { all, reading } = read(dataset, spec);
      expect(all).not.toMatch(/\bpeople who|persons\b/);
      expect(reading.headline.length).toBeLessThan(450);
    }
    expect(read(dataset, { kind: "correlation", x: "x", y: "y" }).all).toMatch(/These rows are states, not a random sample of people/);
  });
  it("escapes labels in Markdown and leaves them alone in plain text", () => {
    expect(toMarkdown(`${variableToken("a_b*c")} **x**`)).toBe("*a\\_b\\*c* **x**");
    expect(toPlain(`${variableToken("a_b*c")} **x**`)).toBe('"a_b*c" x');
  });
});

describe("correlation", () => {
  const line = (y: (x: number) => number, n = 60) => {
    const x = Array.from({ length: n }, (_, i) => i);
    return makeDataset([{ name: "x", label: "Hours", data: x }, { name: "y", label: "Score", data: x.map(y) }]);
  };
  const spec = { kind: "correlation", x: "x", y: "y" };
  it("reads a perfect relationship", () => {
    expect(read(line((x) => 2 * x + 1), spec).reading.headline).toMatch(/perfectly related/);
  });
  it("points out a curve that r misses", () => {
    const { reading, all } = read(line((x) => (x - 29.5) ** 2), spec);
    expect(reading.headline).toMatch(/no clear evidence of a straight-line relationship/);
    expect(all).toMatch(/follow a curve more closely/);
  });
  it("names a point that drives the result", () => {
    const { all } = read(line((x) => (x === 59 ? 900 : (x * 7) % 5), 60), spec);
    expect(all).toMatch(/One unusual point makes a difference/);
  });
  it("handles r of exactly 0", () => {
    const dataset = makeDataset([{ name: "x", label: "X", data: [0, 0, 1, 1] }, { name: "y", label: "Y", data: [0, 1, 0, 1] }]);
    expect(read(dataset, spec).reading.headline).toMatch(/r = 0\)/);
  });
});

describe("regression", () => {
  const n = 900;
  const party: number[] = Array.from({ length: n }, (_, i) => 1 + (i % 3));
  const age = Array.from({ length: n }, (_, i) => 18 + ((i * 37) % 60));
  const vote: number[] = party.map((p, i) => (((i * 7919) % 1000) / 1000 < [0.2, 0.75, 0.5][p - 1] + (age[i] - 47) / 200 ? 1 : 0));
  const weight = party.map((_, i) => 0.5 + ((i * 13) % 10) / 6);
  const dataset = makeDataset(
    [
      { name: "vote", label: "Turnout", data: vote, values: yesNo },
      { name: "party", label: "Party", data: party, values: [...parties, { code: 3, label: "Independent" }] },
      { name: "age", label: "Age", data: age, min: 18, max: 77, unit: "years" },
    ],
    { weight },
  );
  const logitSpec = { kind: "regression", model: "logit", outcome: "vote", predictors: [{ variable: "party", as: "categorical" }, { variable: "age", as: "numeric" }] };

  it.each([true, false])("recovers group probabilities from the reported ones (weighted: %s)", (weighted) => {
    const { result } = read(dataset, { ...logitSpec, weighted });
    const regression = result as RegressionResult;
    const b = Object.fromEntries(regression.coefficients.map((c) => [c.term, c.estimate]));
    const w = weighted ? weight : weight.map(() => 1);
    const meanAge = age.reduce((sum, a, i) => sum + a * w[i], 0) / w.reduce((x, y) => x + y, 0);
    const groups = groupProbabilities(regression, "party")!;
    expect(groups.map(({ category }) => category.code)).toEqual([1, 2, 3]);
    for (const { category, probability } of groups) {
      const eta = b["(Intercept)"] + b.age * meanAge + (b[`party:${category.code}`] ?? 0);
      expect(probability).toBeCloseTo(1 / (1 + Math.exp(-eta)), 8);
    }
    const share = vote.reduce((sum, v, i) => sum + v * w[i], 0) / w.reduce((x, y) => x + y, 0);
    expect(majorityShare(regression.fit.nullDeviance!, n)).toBeCloseTo(Math.max(share, 1 - share), 6);
  });

  it("never shows log-odds without translating them", () => {
    const { all } = read(dataset, logitSpec);
    expect(all).toMatch(/odds ratio/);
    expect(all).toMatch(/predicted probability/);
    expect(all).not.toMatch(/log-odds|logit/i);
  });

  it("does not interpret estimates from perfect prediction", () => {
    const perfect = makeDataset([
      { name: "vote", label: "Turnout", data: party.map((p) => (p === 1 ? 1 : p === 2 ? 0 : Number(p > 5))), values: yesNo },
      { name: "party", label: "Party", data: party, values: [...parties, { code: 3, label: "Independent" }] },
    ]);
    const { reading, all } = read(perfect, { ...logitSpec, predictors: [{ variable: "party", as: "categorical" }] });
    expect(reading.headline).toMatch(/does not give usable estimates/);
    expect(all).toMatch(/Some estimates cannot be trusted/);
  });

  it("copes with missing optional fields", () => {
    const result = runAnalysis(dataset, { dataset: "test", weighted: false, ...logitSpec } as unknown as AnalysisSpec) as RegressionResult;
    const bare: RegressionResult = { ...result, predictedChanges: undefined, fit: {}, event: undefined, coefficients: result.coefficients.map((c) => ({ ...c, oddsRatio: undefined, oddsRatioLow: undefined, oddsRatioHigh: undefined })) };
    const reading = interpret(bare, dataset);
    expectWellFormed(reading, "bare logit");
    expect(reading.headline).toMatch(/the odds that a person voted are/);
  });
});

describe("describe", () => {
  const group = (counts: number[]) =>
    makeDataset([{ name: "g", label: "Group", data: counts.flatMap((k, code) => Array<number>(k).fill(code)), values: counts.map((_, code) => ({ code, label: `Group ${code}` })) }]);
  const spec = { kind: "describe", variable: "g" };
  it("reports ties", () => {
    expect(read(group([50, 50, 20]), spec).reading.headline).toMatch(/are tied: "Group 0" and "Group 1", each with 42%/);
  });
  it("handles a single category", () => {
    expect(read(group([40, 0]), spec).reading.headline).toMatch(/^Everyone in this analysis is in the same category/);
  });
  it("notices a lopsided distribution", () => {
    const data = Array.from({ length: 400 }, (_, i) => Math.round(20000 * Math.exp((i % 100) / 25)));
    const { all } = read(makeDataset([{ name: "g", label: "Income", data, unit: "dollars" }]), spec);
    expect(all).toMatch(/lopsided, with a longer tail toward high values\. That tail pulls the mean above the median/);
    expect(all).toMatch(/\$\d/);
  });
  it("handles one person", () => {
    read(makeDataset([{ name: "g", label: "Score", data: [3] }]), spec);
  });
});

describe("numbers", () => {
  it("prints p-values without crossing the .05 line", () => {
    expect([0, 0.0004, 0.004, 0.034, 0.0496, 0.0504, 0.27, 1].map(pText)).toEqual(["p < .001", "p < .001", "p = .004", "p = .03", "p = .0496", "p = .0504", "p = .27", "p > .99"]);
    expect([0, 0.004, 0.01, 0.049, 0.27, 1].map(oddsOfChance)).toEqual(["less than 1 time in 1,000", "about 4 times in 1,000", "about 1 time in 100", "just under 5 times in 100", "about 27 times in 100", "more than 99 times in 100"]);
  });
  it("prints gaps that match the printed numbers", () => {
    for (let a = 0; a <= 100; a += 0.37) {
      for (let b = 0; b <= a; b += 1.13) {
        const pair = percentPair(a, b);
        expect(Math.abs(parseFloat(pair.a) - parseFloat(pair.b) - pair.gap)).toBeLessThan(1e-9);
        expect(Math.abs(pair.gap - (a - b))).toBeLessThan(0.51);
      }
    }
    expect(percentPair(45.4, 40.6)).toMatchObject({ a: "45.4%", b: "40.6%", gapText: "4.8 percentage points" });
    expect(roundedPair(3.244, 1.716, 2)).toMatchObject({ a: 3.24, b: 1.72, gap: 1.52 });
  });
});

describe("choosing the comparison", () => {
  it("prefers Democrats and Republicans, unless their gap is noise and another is not", () => {
    const party: number[] = [], vote: number[] = [];
    const add = (code: number, yes: number, n: number) => { for (let i = 0; i < n; i++) { party.push(code); vote.push(i < yes ? 1 : 0); } };
    const build = (d: number, r: number, i: number) => {
      party.length = vote.length = 0;
      add(1, d, 600); add(2, r, 600); add(3, i, 600);
      return makeDataset([
        { name: "vote", label: "Turnout", data: [...vote], values: yesNo },
        { name: "party", label: "Party", data: [...party], values: [...parties, { code: 3, label: "Independent" }] },
      ]);
    };
    expect(read(build(420, 300, 290), crosstab).reading.headline).toMatch(/^Democrats were much more likely than Republicans/);
    expect(read(build(360, 342, 310), crosstab).reading.headline).toMatch(/^Democrats were somewhat more likely than Independents/);
  });
});
