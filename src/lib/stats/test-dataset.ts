import { Dataset } from "@/lib/data/dataset";
import type { DatasetMeta, ValueLabel, VariableMeta } from "@/lib/data/types";

interface TestVariable {
  data: number[];
  level?: VariableMeta["level"];
  labels?: Record<number, string>;
  wave?: VariableMeta["wave"];
}

/** Builds a small in-memory dataset for unit tests. NaN = missing. */
export function makeDataset(
  variables: Record<string, TestVariable>,
  weights: Record<string, number[]> = {},
  rowLabels: string[] | null = null,
): Dataset {
  const columns = [...Object.entries(variables).map(([name, v]) => [name, v.data] as const), ...Object.entries(weights)];
  const n = columns[0][1].length;
  const values = new Float64Array(columns.flatMap(([, data]) => data));
  const meta: DatasetMeta = {
    formatVersion: 1, id: "test", title: "Test", shortTitle: "Test", description: "", citation: "", sourceUrl: "", license: "",
    n, rowLabels, topics: [], binByteLength: values.byteLength, binSha256: "",
    weights: Object.keys(weights).map((name, i) => ({ name, label: name, role: i === 0 ? "default" : "post" })),
    variables: Object.entries(variables).map(([name, v]): VariableMeta => ({
      name, label: name, level: v.level ?? (v.labels ? "nominal" : "interval"), topic: "", storage: "f64", wave: v.wave,
      validN: v.data.filter((x) => !Number.isNaN(x)).length,
      ...(v.labels ? { values: Object.entries(v.labels).map(([code, label]): ValueLabel => ({ code: Number(code), label })).sort((a, b) => a.code - b.code) } : {}),
    })),
    columns: columns.map(([name], i) => ({ name, storage: "f64", offset: i * n * 8, byteLength: n * 8 })),
  };
  return new Dataset(meta, new Uint8Array(values.buffer));
}

/** Repeats a pattern to `n` values. */
export const cycle = (pattern: number[], n: number) => Array.from({ length: n }, (_, i) => pattern[i % pattern.length]);
