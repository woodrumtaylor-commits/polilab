import "server-only";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { createClient, type Client } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import * as schema from "./schema";

export type DB = LibSQLDatabase<typeof schema>;

const DEFAULT_URL = "file:./.data/polilab.db";

/** Opens a database without migrating it. Tests use this with ":memory:". */
export function openDb(url: string, authToken?: string): { db: DB; client: Client } {
  if (url.startsWith("file:")) {
    const file = url.slice("file:".length);
    if (file && !file.startsWith(":")) mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  }
  const client = createClient({ url, authToken });
  return { db: drizzle({ client, schema }), client };
}

/** Applies every pending migration from /drizzle. Safe to call repeatedly. */
export async function migrateDb(db: DB): Promise<void> {
  await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
}

type Cached = { ready: Promise<DB> };
const globalCache = globalThis as unknown as { __polilabDb?: Cached };

/**
 * The application database, opened and migrated on first use.
 * Local development needs no setup (a SQLite file under .data/); production sets DATABASE_URL
 * (and DATABASE_AUTH_TOKEN) to a libSQL / Turso database.
 */
export function getDb(): Promise<DB> {
  if (!globalCache.__polilabDb) {
    const { db } = openDb(process.env.DATABASE_URL ?? DEFAULT_URL, process.env.DATABASE_AUTH_TOKEN);
    const ready =
      process.env.SKIP_AUTO_MIGRATE === "1" ? Promise.resolve(db) : migrateDb(db).then(() => db);
    globalCache.__polilabDb = { ready };
    ready.catch(() => {
      globalCache.__polilabDb = undefined;
    });
  }
  return globalCache.__polilabDb.ready;
}
