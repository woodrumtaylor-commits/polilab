import type { ColumnMeta, DatasetMeta, VariableMeta, WeightMeta } from "./types";

export interface ResolvedWeight {
  meta: WeightMeta;
  /** One weight per row; NaN where the respondent has no weight (such rows are excluded). */
  values: Float64Array;
}

/**
 * An in-memory dataset: metadata plus lazily decoded columns.
 * Works the same in the browser and in Node (no I/O here; see load-browser.ts / load-node.ts).
 */
export class Dataset {
  readonly meta: DatasetMeta;
  readonly n: number;

  private readonly bytes: Uint8Array;
  private readonly columnIndex = new Map<string, ColumnMeta>();
  private readonly variableIndex = new Map<string, VariableMeta>();
  private readonly cache = new Map<string, Float64Array>();

  constructor(meta: DatasetMeta, buffer: ArrayBuffer | Uint8Array) {
    if (meta.formatVersion !== 1) {
      throw new Error(`Unsupported dataset format version: ${String(meta.formatVersion)}`);
    }
    this.meta = meta;
    this.n = meta.n;
    this.bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    if (this.bytes.byteLength !== meta.binByteLength) {
      throw new Error(
        `Dataset ${meta.id}: expected ${meta.binByteLength} bytes of column data, got ${this.bytes.byteLength}`,
      );
    }
    for (const column of meta.columns) this.columnIndex.set(column.name, column);
    for (const variable of meta.variables) this.variableIndex.set(variable.name, variable);
  }

  get id(): string {
    return this.meta.id;
  }

  get hasWeights(): boolean {
    return this.meta.weights.length > 0;
  }

  hasVariable(name: string): boolean {
    return this.variableIndex.has(name);
  }

  /** Metadata for an analysis variable. Throws if the name is unknown. */
  variable(name: string): VariableMeta {
    const variable = this.variableIndex.get(name);
    if (!variable) throw new Error(`Unknown variable "${name}" in dataset ${this.meta.id}`);
    return variable;
  }

  /**
   * Values of a variable or weight column as doubles, one per row, NaN = missing.
   * The returned array is cached and shared: treat it as read-only.
   */
  column(name: string): Float64Array {
    const cached = this.cache.get(name);
    if (cached) return cached;
    const column = this.columnIndex.get(name);
    if (!column) throw new Error(`Unknown column "${name}" in dataset ${this.meta.id}`);

    const out = new Float64Array(this.n);
    const { offset, storage } = column;
    if (storage === "u8") {
      for (let i = 0; i < this.n; i++) {
        const value = this.bytes[offset + i];
        out[i] = value === 255 ? NaN : value;
      }
    } else {
      const view = new DataView(this.bytes.buffer, this.bytes.byteOffset + offset, column.byteLength);
      if (storage === "f32") {
        for (let i = 0; i < this.n; i++) out[i] = view.getFloat32(i * 4, true);
      } else {
        for (let i = 0; i < this.n; i++) out[i] = view.getFloat64(i * 8, true);
      }
    }
    this.cache.set(name, out);
    return out;
  }

  /**
   * The survey weight that applies to an analysis using the given variables:
   * the "post" weight if any variable comes from the post-election wave, otherwise the default weight.
   * Returns null when the dataset has no weights.
   */
  weightFor(variableNames: string[]): ResolvedWeight | null {
    if (!this.hasWeights) return null;
    const usesPost = variableNames.some((name) => this.variableIndex.get(name)?.wave === "post");
    const post = this.meta.weights.find((weight) => weight.role === "post");
    const fallback = this.meta.weights.find((weight) => weight.role === "default") ?? this.meta.weights[0];
    const meta = usesPost && post ? post : fallback;
    return { meta, values: this.column(meta.name) };
  }

  /** Label for a category code, or the code itself when the variable has no value labels. */
  labelFor(variableName: string, code: number): string {
    const variable = this.variable(variableName);
    const match = variable.values?.find((value) => value.code === code);
    return match ? match.label : String(code);
  }
}
