/**
 * Dataset package format, version 1.
 *
 * A dataset is two files served from /public/datasets/<id>/:
 *   meta.json     – this metadata (DatasetMeta)
 *   data.bin.gz   – gzip of the column blocks, concatenated in `columns` order with no padding
 *
 * Column storage:
 *   "u8"  – one byte per row, 255 = missing
 *   "f32" – little-endian IEEE float, NaN = missing
 *   "f64" – little-endian IEEE double, NaN = missing
 *
 * The Python pipeline in /data-pipeline writes this format; `Dataset` (dataset.ts) reads it.
 */

export type MeasurementLevel = "nominal" | "ordinal" | "interval";

/** Conventional partisan colouring hint for a category (charts only). */
export type Tone = "dem" | "rep" | "ind";

export type StorageType = "u8" | "f32" | "f64";

export type Wave = "pre" | "post";

export interface ValueLabel {
  code: number;
  label: string;
  tone?: Tone;
}

export interface VariableMeta {
  /** Short snake_case name students see, e.g. "pid3". */
  name: string;
  /** Short human label, e.g. "Party identification (3 categories)". */
  label: string;
  /** Full survey question wording, when known. */
  question?: string;
  level: MeasurementLevel;
  /** Required for nominal and ordinal variables, in ascending code order. Absent for interval. */
  values?: ValueLabel[];
  /** Topic id (see DatasetMeta.topics). */
  topic: string;
  /** Survey wave the variable comes from; decides which weight applies. */
  wave?: Wave;
  /** Original variable name(s) in the source data. */
  source?: string[];
  /** How the variable was recoded or constructed. */
  note?: string;
  /** Interval variables only. */
  min?: number;
  max?: number;
  unit?: string;
  storage: StorageType;
  /** Unweighted count of non-missing rows. */
  validN: number;
}

export interface WeightMeta {
  name: string;
  label: string;
  /** "default" applies unless a post-wave variable is involved, then "post" applies. */
  role: "default" | "post";
  source?: string;
}

export interface TopicMeta {
  id: string;
  label: string;
}

export interface ColumnMeta {
  name: string;
  storage: StorageType;
  offset: number;
  byteLength: number;
}

export interface DatasetMeta {
  formatVersion: 1;
  id: string;
  title: string;
  shortTitle: string;
  description: string;
  citation: string;
  sourceUrl: string;
  sourceVersion?: string;
  license: string;
  /** Number of rows. */
  n: number;
  /** Optional label per row (e.g. state names) for small aggregate datasets; null for surveys. */
  rowLabels: string[] | null;
  /** Empty when the dataset has no survey weights. */
  weights: WeightMeta[];
  /** Display order of topics. */
  topics: TopicMeta[];
  /** Analysis variables, in display order within each topic. */
  variables: VariableMeta[];
  /** Every variable and weight column, in file order. */
  columns: ColumnMeta[];
  binByteLength: number;
  binSha256: string;
}

/** Lightweight entry for listing datasets without loading them. */
export interface DatasetSummary {
  id: string;
  title: string;
  shortTitle: string;
  description: string;
}
