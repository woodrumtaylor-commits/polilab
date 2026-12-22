import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import type { ColumnMeta, DatasetMeta, StorageType } from "../../src/lib/data/types";

export interface ColumnData {
  name: string;
  storage: StorageType;
  /** One value per row; NaN = missing. */
  values: ArrayLike<number>;
}

const BYTES: Record<StorageType, number> = { u8: 1, f32: 4, f64: 8 };

/**
 * Writes a dataset package (meta.json + data.bin.gz) in format version 1.
 * `meta` is everything except the fields computed here (columns, binByteLength, binSha256).
 */
export function writeDatasetPackage(
  dir: string,
  meta: Omit<DatasetMeta, "columns" | "binByteLength" | "binSha256">,
  columns: ColumnData[],
): DatasetMeta {
  const n = meta.n;
  const total = columns.reduce((sum, column) => sum + BYTES[column.storage] * n, 0);
  const bytes = new Uint8Array(total);
  const view = new DataView(bytes.buffer);
  const columnMeta: ColumnMeta[] = [];

  let offset = 0;
  for (const column of columns) {
    if (column.values.length !== n) {
      throw new Error(`Column ${column.name} has ${column.values.length} rows, expected ${n}`);
    }
    const byteLength = BYTES[column.storage] * n;
    for (let i = 0; i < n; i++) {
      const value = column.values[i];
      if (column.storage === "u8") {
        if (Number.isNaN(value)) bytes[offset + i] = 255;
        else if (Number.isInteger(value) && value >= 0 && value <= 254) bytes[offset + i] = value;
        else throw new Error(`Column ${column.name}, row ${i}: ${value} does not fit in u8`);
      } else if (column.storage === "f32") {
        view.setFloat32(offset + i * 4, value, true);
      } else {
        view.setFloat64(offset + i * 8, value, true);
      }
    }
    columnMeta.push({ name: column.name, storage: column.storage, offset, byteLength });
    offset += byteLength;
  }

  const full: DatasetMeta = {
    ...meta,
    columns: columnMeta,
    binByteLength: total,
    binSha256: createHash("sha256").update(bytes).digest("hex"),
  };
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, "meta.json"), JSON.stringify(full, null, 2) + "\n");
  writeFileSync(path.join(dir, "data.bin.gz"), gzipSync(bytes, { level: 9 }));
  return full;
}
