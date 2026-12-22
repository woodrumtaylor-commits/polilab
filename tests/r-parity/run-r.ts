import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Dataset } from "../../src/lib/data/dataset";
import { generateRCode } from "../../src/lib/rcode";
import type { AnalysisSpec } from "../../src/lib/stats/types";

export interface Reference {
  spec: AnalysisSpec;
  /** The generated R script that produced the values. */
  script: string;
  /** Numbers read from R, in the shape of the matching AnalysisResult. `error` when the script failed. */
  values: Record<string, unknown>;
}

/** Runs the R script PoliLab generates for each spec and returns the numbers R computes. */
export function runInR(dataset: Dataset, csvPath: string, cases: { id: string; spec: AnalysisSpec }[], keep = false) {
  const work = mkdtempSync(path.join(tmpdir(), "polilab-r-"));
  mkdirSync(work, { recursive: true });
  const csvFileName = path.basename(csvPath);
  copyFileSync(csvPath, path.join(work, csvFileName));
  const scripts = new Map<string, string>();
  for (const { id, spec } of cases) {
    const script = generateRCode(spec, dataset, { csvFileName });
    scripts.set(id, script);
    writeFileSync(path.join(work, `${id}.R`), script);
    writeFileSync(path.join(work, `${id}.spec.json`), JSON.stringify(spec));
  }
  execFileSync("Rscript", [path.join(__dirname, "extract.R"), work], { stdio: "inherit", env: { ...process.env, LC_ALL: "C.UTF-8" } });
  const references = new Map<string, Reference>();
  for (const { id, spec } of cases) {
    const values = JSON.parse(readFileSync(path.join(work, `${id}.out.json`), "utf8"));
    references.set(id, { spec, script: scripts.get(id)!, values });
  }
  const version = readFileSync(path.join(work, "version.txt"), "utf8").trim();
  if (keep) console.log(`Work files kept in ${work}`);
  else rmSync(work, { recursive: true, force: true });
  return { references, version };
}
