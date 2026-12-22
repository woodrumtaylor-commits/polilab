import type { Dataset } from "./dataset";

/**
 * The dataset as CSV text for use in R: one column per variable (numeric codes, exactly as the
 * app uses them) followed by the weight columns. Missing values are empty cells (read as NA).
 * Returned as chunks so large datasets never need one giant string.
 */
export function* datasetToCsvChunks(dataset: Dataset, rowsPerChunk = 5000): Generator<string> {
  const names = [...dataset.meta.variables.map((v) => v.name), ...dataset.meta.weights.map((w) => w.name)];
  const columns = names.map((name) => dataset.column(name));
  yield names.join(",") + "\n";
  for (let start = 0; start < dataset.n; start += rowsPerChunk) {
    const end = Math.min(dataset.n, start + rowsPerChunk);
    const lines: string[] = [];
    for (let i = start; i < end; i++) {
      let line = "";
      for (let c = 0; c < columns.length; c++) {
        const value = columns[c][i];
        if (c > 0) line += ",";
        if (!Number.isNaN(value)) line += String(value);
      }
      lines.push(line);
    }
    yield lines.join("\n") + "\n";
  }
}

export function datasetToCsv(dataset: Dataset): string {
  return [...datasetToCsvChunks(dataset)].join("");
}
