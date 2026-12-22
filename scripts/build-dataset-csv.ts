/**
 * Writes the CSV that R users download for a dataset shipped with the app:
 *   public/datasets/<id>/<id>.csv.gz
 *
 *   npx tsx scripts/build-dataset-csv.ts <datasetId>
 */
import { createWriteStream, existsSync, statSync } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createGzip } from "node:zlib";
import { datasetToCsvChunks } from "../src/lib/data/csv";
import { loadPublicDataset } from "../src/lib/data/load-node";

async function main() {
  const id = process.argv[2];
  const root = path.join(__dirname, "..");
  if (!id || !/^[\w-]+$/.test(id) || !existsSync(path.join(root, "public", "datasets", id, "meta.json"))) {
    console.error("Usage: npx tsx scripts/build-dataset-csv.ts <datasetId>   (a folder in public/datasets)");
    process.exit(1);
  }
  const dataset = loadPublicDataset(id, root);
  const target = path.join(root, "public", "datasets", id, `${id}.csv.gz`);
  await pipeline(Readable.from(datasetToCsvChunks(dataset)), createGzip({ level: 9 }), createWriteStream(target));
  console.log(`Wrote ${target}: ${dataset.n} rows, ${(statSync(target).size / 1e6).toFixed(2)} MB`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
