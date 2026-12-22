/**
 * Regenerates tests/r-parity/reference/*.json by running R. Needs Rscript with the survey and jsonlite packages.
 *
 *   npx tsx tests/r-parity/generate-references.ts            all reference files
 *   npx tsx tests/r-parity/generate-references.ts --keep     also keep the scripts and printed output R produced
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { loadDatasetFromDir } from "../../src/lib/data/load-node";
import { runAnalysis } from "../../src/lib/stats";
import { parityCases } from "./cases";
import { compareWithR } from "./compare";
import { runInR } from "./run-r";

const fixture = path.join(__dirname, "..", "fixtures", "mini");
const output = path.join(__dirname, "reference");
const dataset = loadDatasetFromDir(fixture);

const { references, version } = runInR(dataset, path.join(fixture, "mini.csv"), parityCases, process.argv.includes("--keep"));
writeFileSync(
  path.join(output, "analyses.json"),
  JSON.stringify({ version, cases: Object.fromEntries(references) }, null, 1) + "\n",
);

const distributions = path.join(output, "distributions.json");
execFileSync("Rscript", [path.join(__dirname, "distributions.R"), distributions], { stdio: "inherit" });
JSON.parse(readFileSync(distributions, "utf8"));

// Summary by kind of analysis.
const summary = new Map<string, { specs: number; values: number; worst: number; where: string; failures: number }>();
for (const [id, reference] of references) {
  const { spec, values } = reference;
  const kind = `${spec.kind === "regression" ? spec.model : spec.kind} ${spec.weighted ? "weighted" : "unweighted"}`;
  const row = summary.get(kind) ?? { specs: 0, values: 0, worst: 0, where: "", failures: 0 };
  const comparison = compareWithR(values, runAnalysis(dataset, spec));
  row.specs++;
  row.values += comparison.compared;
  row.failures += comparison.failures.length;
  if (comparison.worst > row.worst) {
    row.worst = comparison.worst;
    row.where = `${id}: ${comparison.worstPath}`;
  }
  for (const failure of comparison.failures) console.error(`${id}  ${failure}`);
  summary.set(kind, row);
}
console.log(version);
console.table(Object.fromEntries([...summary].map(([kind, row]) => [kind, { ...row, worst: row.worst.toExponential(1) }])));
