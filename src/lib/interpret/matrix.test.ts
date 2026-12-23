import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadDatasetFromDir } from "@/lib/data/load-node";
import { isAnalysisError, runAnalysis } from "@/lib/stats";
import type { AnalysisSpec, Filter } from "@/lib/stats/types";
import { interpret } from "./index";
import { expectWellFormed } from "./test-helpers";

const mini = loadDatasetFromDir(path.join(process.cwd(), "tests/fixtures/mini"));
const names = mini.meta.variables.map(({ name }) => name);
const pairs = names.flatMap((a) => names.filter((b) => b !== a).map((b): [string, string] => [a, b]));
const filterSets: (Filter[] | undefined)[] = [undefined, [{ variable: "age", max: 21 }], [{ variable: "gender", in: [2] }, { variable: "ideo5", in: [1, 2] }]];

/** Runs every spec the engine accepts; returns how many there were. */
function checkAll(specs: AnalysisSpec[]): number {
  let checked = 0;
  for (const spec of specs) {
    let result;
    try {
      result = runAnalysis(mini, spec);
    } catch (error) {
      if (isAnalysisError(error)) continue;
      throw error;
    }
    const reading = interpret(result, mini);
    expectWellFormed(reading, JSON.stringify(spec));
    expect(interpret(result, mini)).toEqual(reading);
    checked++;
  }
  return checked;
}

/** The top category, or the top two when there are more than two. */
const eventFor = (outcome: string) => {
  const codes = mini.variable(outcome).values!.map(({ code }) => code);
  return codes.slice(codes.length > 2 ? -2 : -1);
};

const variants = (build: (base: { dataset: string; weighted: boolean; filters?: Filter[] }) => AnalysisSpec[]) =>
  [true, false].flatMap((weighted) => filterSets.flatMap((filters) => build({ dataset: "mini", weighted, ...(filters ? { filters } : {}) })));

describe("every valid pairing of fixture variables reads well", () => {
  it("describe", () => {
    expect(checkAll(variants((base) => names.map((variable) => ({ ...base, kind: "describe", variable }))))).toBeGreaterThan(50);
  });
  it("crosstab", () => {
    expect(checkAll(variants((base) => pairs.map(([row, col]) => ({ ...base, kind: "crosstab", row, col }))))).toBeGreaterThan(200);
  });
  it("means", () => {
    expect(checkAll(variants((base) => pairs.map(([outcome, group]) => ({ ...base, kind: "means", outcome, group }))))).toBeGreaterThan(150);
  });
  it("correlation", () => {
    expect(checkAll(variants((base) => pairs.map(([x, y]) => ({ ...base, kind: "correlation", x, y }))))).toBeGreaterThan(100);
  });
  it("regression with one predictor", () => {
    const specs = variants((base) =>
      pairs.flatMap(([outcome, variable]) =>
        (["ols", "logit"] as const).flatMap((model) =>
          (["numeric", "categorical"] as const).map((as): AnalysisSpec => {
            const values = mini.variable(outcome).values;
            return { ...base, kind: "regression", model, outcome, ...(model === "logit" && values ? { event: [values[values.length - 1].code] } : {}), predictors: [{ variable, as }] };
          }),
        ),
      ),
    );
    expect(checkAll(specs)).toBeGreaterThan(300);
  });
  it("controlled comparisons", () => {
    const controls = ["party", "gender", "educ", "guns_index", "turnout"];
    const specs = variants((base) =>
      pairs.flatMap(([a, b]) =>
        controls
          .filter((control) => control !== a && control !== b)
          .flatMap((control): AnalysisSpec[] => [
            { ...base, kind: "crosstab", row: a, col: b, control },
            { ...base, kind: "means", outcome: a, group: b, control },
          ]),
      ),
    );
    expect(checkAll(specs)).toBeGreaterThan(1000);
  });
  it("regression with several predictors", () => {
    const sets = [["party", "age", "gender"], ["ideo5", "educ", "region", "age"], ["party", "ideo5", "educ", "region", "gender", "age", "guns_index"]];
    const specs = variants((base) =>
      names.flatMap((outcome) =>
        sets.flatMap((set) =>
          (["ols", "logit"] as const).flatMap((model) =>
            [true, false].map((ordinalAsNumber): AnalysisSpec => ({
              ...base, kind: "regression", model, outcome,
              ...(model === "logit" && mini.variable(outcome).values ? { event: eventFor(outcome) } : {}),
              predictors: set.filter((name) => name !== outcome).map((variable) => {
                const { level } = mini.variable(variable);
                return { variable, as: level === "interval" || (ordinalAsNumber && level === "ordinal") ? "numeric" : "categorical" };
              }),
            })),
          ),
        ),
      ),
    );
    expect(checkAll(specs)).toBeGreaterThan(100);
  });
});
