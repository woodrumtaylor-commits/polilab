import "server-only";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { createClient, type Client } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import * as schema from "./schema";

export type DB = LibSQLDatabase<typeof schema>;

const DEFAULT_URL = "file:./.data/polilab.db";

type Env = Record<string, string | undefined>;

/**
 * Where the database is. DATABASE_URL and DATABASE_AUTH_TOKEN come first; the TURSO_ names are the ones
 * that the Turso integration for Vercel adds to a project, so a connected database needs no extra setup.
 */
export function databaseSettings(env: Env = process.env): { url: string; authToken?: string } {
  return {
    url: env.DATABASE_URL || env.TURSO_DATABASE_URL || DEFAULT_URL,
    authToken: env.DATABASE_AUTH_TOKEN || env.TURSO_AUTH_TOKEN || undefined,
  };
}

/** True when the database is a server somewhere else, not a file on this machine. */
export const isHostedDatabase = (env: Env = process.env) => !databaseSettings(env).url.startsWith("file:");

/**
 * False on Vercel until a hosted database is connected: its disk is read-only, so the local file cannot be
 * used there. Pages that need accounts check this and explain, where they would otherwise fail.
 */
export const hasUsableDatabase = (env: Env = process.env) => env.VERCEL !== "1" || isHostedDatabase(env);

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
  if (!hasUsableDatabase()) {
    return Promise.reject(new Error("No database is connected. Set DATABASE_URL and DATABASE_AUTH_TOKEN, or connect a Turso database to the project."));
  }
  if (!globalCache.__polilabDb) {
    const { url, authToken } = databaseSettings();
    const { db } = openDb(url, authToken);
    const ready =
      process.env.SKIP_AUTO_MIGRATE === "1" ? Promise.resolve(db) : migrateDb(db).then(() => db);
    globalCache.__polilabDb = { ready };
    ready.catch(() => {
      globalCache.__polilabDb = undefined;
    });
  }
  return globalCache.__polilabDb.ready;
}
