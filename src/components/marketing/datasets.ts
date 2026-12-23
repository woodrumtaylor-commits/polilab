import { readFileSync } from "node:fs";
import path from "node:path";
import { DATASETS } from "@/lib/data/registry";
import type { DatasetMeta } from "@/lib/data/types";

/** The datasets offered to students, with their meta.json. Server only; read when the pages are built. */
export function publicDatasets() {
  return DATASETS.filter((dataset) => !dataset.devOnly).map((summary) => {
    const file = path.join(process.cwd(), "public", "datasets", summary.id, "meta.json");
    return { summary, meta: JSON.parse(readFileSync(file, "utf8")) as DatasetMeta };
  });
}

export function datasetSize(meta: DatasetMeta): string {
  const unit = meta.rowLabels ? "rows (one per state and DC)" : "respondents";
  return `${meta.n.toLocaleString("en-US")} ${unit}, ${meta.variables.length} variables`;
}
