import { readFileSync } from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { Dataset } from "./dataset";
import type { DatasetMeta } from "./types";

/** Loads a dataset package (meta.json + data.bin.gz) from a directory. Node only: scripts and tests. */
export function loadDatasetFromDir(dir: string): Dataset {
  const meta = JSON.parse(readFileSync(path.join(dir, "meta.json"), "utf8")) as DatasetMeta;
  const bytes = gunzipSync(readFileSync(path.join(dir, "data.bin.gz")));
  return new Dataset(meta, new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength));
}

/** Loads a dataset shipped with the app from /public/datasets/<id>. */
export function loadPublicDataset(id: string, projectRoot = process.cwd()): Dataset {
  return loadDatasetFromDir(path.join(projectRoot, "public", "datasets", id));
}
