/**
 * Loads both packages with the app's own loader and runs analyses with the app's own engine.
 * Writes JSON that qa.py compares with pandas.
 *
 *   npx tsx data-pipeline/validate-packages.ts <public/datasets dir> <output.json>
 */
import { writeFileSync } from "node:fs";
import path from "node:path";
import { loadDatasetFromDir } from "../src/lib/data/load-node";
import { runAnalysis } from "../src/lib/stats";

const [root, output] = process.argv.slice(2);

const columns: Record<string, Record<string, { validN: number; sum: number }>> = {};
const datasets = Object.fromEntries(
  ["cps2024", "states2024"].map((id) => {
    const dataset = loadDatasetFromDir(path.join(root, id));
    columns[id] = {};
    for (const { name } of [...dataset.meta.variables, ...dataset.meta.weights]) {
      let validN = 0;
      let sum = 0;
      for (const value of dataset.column(name)) {
        if (Number.isNaN(value)) continue;
        validN++;
        sum += value;
      }
      columns[id][name] = { validN, sum };
      console.log(`${id}\t${name}\t${validN}\t${sum}`);
    }
    return [id, dataset];
  }),
);

const cps = datasets.cps2024;
const states = datasets.states2024;
const base = { dataset: "cps2024", weighted: true } as const;

const analyses = {
  describe: ["voted", "voted_census", "registered_census", "vote_method", "why_not_voted"].map((variable) => {
    const result = runAnalysis(cps, { ...base, kind: "describe", variable });
    return { variable, rows: result.frequencies!.map((f) => ({ code: f.code, percent: f.percent, se: f.se })) };
  }),
  crosstab: ["sex", "age7", "educ", "race", "state"].map((col) => {
    const { table } = runAnalysis(cps, { ...base, kind: "crosstab", row: "voted_census", col });
    return { col, codes: table.colCats.map((c) => c.code), votedPercent: table.colPercent[table.rowCats.findIndex((r) => r.code === 1)] };
  }),
  means: (
    [["age", "voted"], ["educ_years", "race"], ["income_k", "educ"], ["hours", "sex"], ["household_size", "region"]] as const
  ).map(([outcome, group]) => {
    const { table } = runAnalysis(cps, { ...base, kind: "means", outcome, group });
    return { outcome, group, codes: table.groups.map((g) => g.category.code), means: table.groups.map((g) => g.mean), overall: table.overall.mean };
  }),
  correlation: [
    ...(["age", "income_k"] as const).map((x) => {
      const r = runAnalysis(cps, { ...base, kind: "correlation", x, y: "educ_years" });
      return { dataset: "cps2024", x, y: "educ_years", r: r.r, slope: r.line.slope, labels: 0 };
    }),
    ...(["college_pct", "med_income", "white_pct"] as const).map((x) => {
      const r = runAnalysis(states, { dataset: "states2024", weighted: false, kind: "correlation", x, y: "margin" });
      return { dataset: "states2024", x, y: "margin", r: r.r, slope: r.line.slope, labels: r.points.mode === "raw" ? (r.points.labels?.length ?? 0) : 0 };
    }),
  ],
  logit: (() => {
    const predictors = ["age", "educ_years", "income_k"];
    const r = runAnalysis(cps, {
      ...base, kind: "regression", model: "logit", outcome: "voted",
      predictors: predictors.map((variable) => ({ variable, as: "numeric" as const })),
    });
    return { outcome: "voted", predictors, n: r.sample.nValid, estimates: r.coefficients.map((c) => c.estimate) };
  })(),
};

writeFileSync(output, JSON.stringify({ columns, analyses }, null, 1));
