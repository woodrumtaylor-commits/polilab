import { expect } from "vitest";
import { Dataset } from "@/lib/data/dataset";
import type { ColumnMeta, DatasetMeta, VariableMeta } from "@/lib/data/types";
import type { Interpretation } from "./index";

type TestVariable = Partial<VariableMeta> & { name: string; data: number[] };

/** A small in-memory dataset. NaN = missing. */
export function makeDataset(variables: TestVariable[], options: { rowLabels?: string[]; weight?: number[] } = {}): Dataset {
  const n = variables[0].data.length;
  const blocks = [...variables.map(({ name, data }) => ({ name, data })), ...(options.weight ? [{ name: "w", data: options.weight }] : [])];
  const values = new Float64Array(blocks.flatMap(({ data }) => data));
  const columns: ColumnMeta[] = blocks.map(({ name }, i) => ({ name, storage: "f64", offset: i * n * 8, byteLength: n * 8 }));
  const meta: DatasetMeta = {
    formatVersion: 1, id: "test", title: "Test", shortTitle: "Test", description: "", citation: "", sourceUrl: "", license: "",
    n, rowLabels: options.rowLabels ?? null,
    weights: options.weight ? [{ name: "w", label: "Weight", role: "default" }] : [],
    topics: [{ id: "t", label: "T" }],
    variables: variables.map(({ data, ...meta }) => ({
      label: meta.name, level: meta.values ? "nominal" : "interval", topic: "t", storage: "f64",
      validN: data.filter((value) => !Number.isNaN(value)).length, ...meta,
    })),
    columns, binByteLength: values.byteLength, binSha256: "",
  };
  return new Dataset(meta, new Uint8Array(values.buffer));
}

/** Checks that hold for every reading, whatever the analysis. */
export function expectWellFormed(reading: Interpretation, context: string): void {
  expect(reading.headline, context).not.toMatch(/\*\*/);
  expect(reading.details.length, context).toBeGreaterThan(0);
  expect(reading.details.length, context).toBeLessThanOrEqual(5);
  for (const text of [reading.headline, ...reading.details, ...reading.cautions]) {
    const where = `${context}\n${text}`;
    expect(text.trim().length, where).toBeGreaterThan(0);
    expect(text, where).toBe(text.trim());
    expect(text, where).not.toMatch(/NaN|undefined|Infinity|∞|\bnull\b|\[object|–%/);
    expect(text, where).not.toMatch(/\s\s|[\u0000-\u001f]/);
    expect(text, where).not.toMatch(/ [,;:]| \.(?!\d)|\.\.|,,|!|\(\)|""/);
    expect(text, where).toMatch(/\.(\*\*)?$/);
    expect(text, where).not.toMatch(/(?<![\d.,])1 (percentage points|people|times|points|coefficients|groups)\b/);
    expect(text, where).not.toMatch(/\b(proves|causes)\b/);
    // Sentences start with a capital, a digit or a quotation mark.
    expect(text, where).toMatch(/^(\*{1,2})?["\p{Lu}\d]/u);
    const unescaped = text.replace(/\\./g, "");
    expect((unescaped.match(/\*\*/g) ?? []).length % 2, where).toBe(0);
    expect((unescaped.replace(/\*\*/g, "").match(/\*/g) ?? []).length % 2, where).toBe(0);
  }
}
