/**
 * Random stress test against R (not part of the test suite; needs Rscript, survey and jsonlite).
 *
 *   npx tsx tests/r-parity/fuzz.ts [number of specs] [seed] [ids of datasets in public/datasets]
 *
 * Without dataset ids, draws random analyses with random filters on two datasets: the mini fixture and a deliberately awkward one
 * (zero and missing weights, rare categories, negative values, unlabelled codes, few rows).
 */
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { datasetToCsv } from "../../src/lib/data/csv";
import { Dataset } from "../../src/lib/data/dataset";
import { loadDatasetFromDir, loadPublicDataset } from "../../src/lib/data/load-node";
import type { DatasetMeta, VariableMeta } from "../../src/lib/data/types";
import { isAnalysisError, runAnalysis, type AnalysisResult, type AnalysisSpec, type Filter } from "../../src/lib/stats";
import { compareWithR } from "./compare";
import { runInR } from "./run-r";

const count = Number(process.argv[2] ?? 200);
let state = Number(process.argv[3] ?? 1);
const random = () => {
  state = (state + 0x6d2b79f5) >>> 0;
  let t = state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const int = (n: number) => Math.floor(random() * n);
const pickOne = <T>(items: T[]) => items[int(items.length)];

function awkwardDataset(): Dataset {
  const n = 420;
  const labels = (...names: string[]) => names.map((label, i) => ({ code: i + 1, label }));
  const base = { topic: "t", storage: "f64" as const, validN: 0 };
  const latent = Array.from({ length: n }, () => random() + random() + random() - 1.5);
  const column = (fill: (i: number) => number, missing: number) => Array.from({ length: n }, (_, i) => (random() < missing ? NaN : fill(i)));
  const variables: (VariableMeta & { data: number[] })[] = [
    { ...base, name: "rare", label: "Rare \"groups\"", level: "nominal", values: labels("A", "B", "C", "D", "Never"), data: column((i) => (latent[i] > 1 ? 4 : latent[i] > 0.75 ? 3 : latent[i] > 0 ? 2 : 1), 0.05) },
    { ...base, name: "many", label: "Many groups", level: "nominal", values: labels(..."abcdefghijklmnopqrst".split("")), data: column(() => 1 + int(20), 0) },
    { ...base, name: "coded", label: "Unusual codes", level: "ordinal", values: [{ code: -2, label: "Low" }, { code: 0, label: "Mid" }, { code: 7, label: "High" }], data: column((i) => (latent[i] < -0.3 ? -2 : random() < 0.6 ? 0 : 7), 0.1) },
    { ...base, name: "yes", label: "Yes or no", level: "nominal", values: [{ code: 0, label: "No" }, { code: 1, label: "Yes" }], data: column((i) => (latent[i] + random() > 0.6 ? 1 : 0), 0.02) },
    { ...base, name: "money", label: "Dollars", level: "interval", data: column((i) => Math.round(1e6 * Math.exp(latent[i])) / 100 - 9000, 0.03) },
    { ...base, name: "score", label: "Score", level: "interval", data: column((i) => Math.round(4 * latent[i]) * 5, 0) },
    { ...base, name: "tiny", label: "Tiny numbers", level: "interval", data: column((i) => 1e-7 * (latent[i] + 3 * random()), 0) },
  ];
  const weight = Array.from({ length: n }, () => (random() < 0.05 ? 0 : random() < 0.05 ? NaN : Math.exp(1.2 * (random() + random() - 1))));
  const columns = [...variables.map((v) => ({ name: v.name, data: v.data })), { name: "wt", data: weight }];
  const values = new Float64Array(columns.flatMap((c) => c.data));
  const meta: DatasetMeta = {
    formatVersion: 1, id: "awkward", title: "Awkward", shortTitle: "Awkward", description: "", citation: "", sourceUrl: "", license: "",
    n, rowLabels: null, weights: [{ name: "wt", label: "Weight", role: "default" }], topics: [],
    variables: variables.map(({ data, ...v }) => ({ ...v, validN: data.filter((x) => !Number.isNaN(x)).length })),
    columns: columns.map((c, i) => ({ name: c.name, storage: "f64", offset: i * n * 8, byteLength: n * 8 })),
    binByteLength: values.byteLength, binSha256: "",
  };
  return new Dataset(meta, new Uint8Array(values.buffer));
}

function randomSpec(dataset: Dataset): AnalysisSpec {
  const all = dataset.meta.variables;
  const zeroOne = (v: VariableMeta) => v.values?.every(({ code }) => code === 0 || code === 1) ?? false;
  const groups = all.filter((v) => v.level !== "interval").map((v) => v.name);
  const numeric = all.filter((v) => v.level !== "nominal" || zeroOne(v)).map((v) => v.name);
  const different = (from: string[], ...not: string[]) => pickOne(from.filter((name) => !not.includes(name)));
  const filters: Filter[] = [];
  while (random() < 0.45) {
    const v = pickOne(all);
    if (v.values) filters.push({ variable: v.name, in: v.values.map(({ code }) => code).filter(() => random() < 0.6) });
    else {
      const sorted = dataset.column(v.name).filter((x) => !Number.isNaN(x)).sort();
      filters.push({ variable: v.name, min: sorted[int(sorted.length * 0.5)], ...(random() < 0.4 ? { max: sorted[Math.floor(sorted.length * 0.8)] } : {}) });
    }
  }
  const base = { dataset: dataset.id, weighted: random() < 0.65, filters };
  switch (int(6)) {
    case 0:
      return { ...base, kind: "describe", variable: pickOne(all).name };
    case 1: {
      const row = pickOne(groups);
      const col = different(groups, row);
      return { ...base, kind: "crosstab", row, col, ...(random() < 0.4 ? { control: different(groups, row, col) } : {}) };
    }
    case 2: {
      const outcome = pickOne(numeric);
      const group = different(groups, outcome);
      return { ...base, kind: "means", outcome, group, ...(random() < 0.4 ? { control: different(groups, outcome, group) } : {}) };
    }
    case 3: {
      const x = pickOne(numeric);
      return { ...base, kind: "correlation", x, y: different(numeric, x) };
    }
    default: {
      const model = random() < 0.5 ? "ols" : "logit";
      const outcome = model === "ols" ? pickOne(numeric) : pickOne(groups);
      const outcomeMeta = dataset.variable(outcome);
      const predictors: { variable: string; as: "numeric" | "categorical"; reference?: number }[] = [];
      const size = 1 + int(4);
      for (let i = 0; i < size; i++) {
        const variable = different([...groups, ...numeric], outcome, ...predictors.map((p) => p.variable));
        const canNumeric = numeric.includes(variable);
        const as = groups.includes(variable) && (!canNumeric || random() < 0.6) ? "categorical" : "numeric";
        const values = dataset.variable(variable).values;
        predictors.push({ variable, as, ...(as === "categorical" && random() < 0.5 ? { reference: pickOne(values!).code } : {}) });
      }
      const event = model === "logit" && !(zeroOne(outcomeMeta) && random() < 0.5) ? [pickOne(outcomeMeta.values!).code] : undefined;
      return { ...base, kind: "regression", model, outcome, predictors, ...(event ? { event } : {}) };
    }
  }
}

const mini = loadDatasetFromDir(path.join(__dirname, "..", "fixtures", "mini"));
const shipped = process.argv.slice(4).filter((arg) => !arg.startsWith("--"));
const datasets = shipped.length > 0 ? shipped.map((id) => loadPublicDataset(id, path.join(__dirname, "..", ".."))) : [mini, awkwardDataset()];
for (const dataset of datasets) {
  const csv = path.join(mkdtempSync(path.join(tmpdir(), "polilab-fuzz-")), `${dataset.id}.csv`);
  writeFileSync(csv, datasetToCsv(dataset));
  const cases: { id: string; spec: AnalysisSpec }[] = [];
  const results = new Map<string, AnalysisResult>();
  const refused = new Map<string, number>();
  while (cases.length < count) {
    const spec = randomSpec(dataset);
    try {
      const id = `case${String(cases.length).padStart(4, "0")}`;
      results.set(id, runAnalysis(dataset, spec));
      cases.push({ id, spec });
    } catch (error) {
      if (!isAnalysisError(error)) throw error;
      refused.set(error.code, (refused.get(error.code) ?? 0) + 1);
    }
  }
  const { references } = runInR(dataset, csv, cases, process.argv.includes("--keep"));
  let compared = 0;
  let failed = 0;
  let worst = 0;
  let separated = 0;
  let known = 0;
  for (const [id, { spec, values }] of references) {
    const result = results.get(id)!;
    if (result.warnings.some(({ code }) => code === "SEPARATION" || code === "NOT_CONVERGED")) {
      separated++; // no finite estimates exist, so there is nothing to compare
      continue;
    }
    const comparison = compareWithR(values, result);
    // Known, intended differences: the engine reports no standard error for a single case (svymean says 0) and
    // no test when nothing varies within groups (R then divides by rounding noise or zero).
    const total = comparison.failures.length;
    comparison.failures = comparison.failures.filter(
      (text) => !text.includes("engine gives NaN") && !/table\.(test\.\w+: .* engine gives undefined|etaSquared: R gives (NaN|-Inf))/.test(text),
    );
    known += total - comparison.failures.length;
    compared += comparison.compared;
    worst = Math.max(worst, comparison.worst);
    if (comparison.failures.length > 0) {
      failed++;
      console.log(`\n${id} ${JSON.stringify(spec)}\n  n=${result.sample.nValid}\n  ${comparison.failures.slice(0, 5).join("\n  ")}`);
    }
  }
  console.log(`${dataset.id}: ${cases.length} specs, ${compared} values, worst relative difference ${worst.toExponential(1)}, ${failed} specs with a mismatch, ${known} known differences, ${separated} skipped (separation), refused: ${JSON.stringify(Object.fromEntries(refused))}`);
}
