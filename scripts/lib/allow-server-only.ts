/**
 * Import this first in a script that uses server modules. The `server-only` package throws outside a
 * React Server Components build; scripts run in plain Node, so an empty module is put in its place.
 */
import Module, { createRequire } from "node:module";
import path from "node:path";

const require_ = createRequire(path.join(process.cwd(), "package.json"));
const file = require_.resolve("server-only");
const stub = new Module(file);
stub.filename = file;
stub.loaded = true;
require_.cache[file] = stub;
