import { Dataset } from "./dataset";
import type { DatasetMeta } from "./types";

const cache = new Map<string, Promise<Dataset>>();

/** Gunzips when the bytes are gzip (some hosts already decode .gz files in transit). */
async function maybeGunzip(bytes: Uint8Array): Promise<Uint8Array> {
  const isGzip = bytes.length > 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
  if (!isGzip) return bytes;
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function fetchDataset(id: string, baseUrl: string): Promise<Dataset> {
  const [metaResponse, dataResponse] = await Promise.all([
    fetch(`${baseUrl}/${id}/meta.json`),
    fetch(`${baseUrl}/${id}/data.bin.gz`),
  ]);
  if (!metaResponse.ok || !dataResponse.ok) {
    throw new Error(`Could not load dataset "${id}" (HTTP ${metaResponse.status}/${dataResponse.status})`);
  }
  const meta = (await metaResponse.json()) as DatasetMeta;
  const raw = new Uint8Array(await dataResponse.arrayBuffer());
  return new Dataset(meta, await maybeGunzip(raw));
}

/** Loads a dataset in the browser. Repeated calls share one download. */
export function loadDataset(id: string, baseUrl = "/datasets"): Promise<Dataset> {
  const key = `${baseUrl}/${id}`;
  let pending = cache.get(key);
  if (!pending) {
    pending = fetchDataset(id, baseUrl).catch((error) => {
      cache.delete(key);
      throw error;
    });
    cache.set(key, pending);
  }
  return pending;
}
