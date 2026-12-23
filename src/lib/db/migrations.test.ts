import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { asc } from "drizzle-orm";
import { migrate } from "drizzle-orm/libsql/migrator";
import { afterAll, describe, expect, it } from "vitest";
import { migrateDb, openDb } from "./client";
import { assignments } from "./schema";

const temporary: string[] = [];
afterAll(() => temporary.forEach((folder) => rmSync(folder, { recursive: true, force: true })));

/** The migrations folder as it was when it held only its first `count` migrations. */
function firstMigrations(count: number): string {
  const folder = mkdtempSync(path.join(os.tmpdir(), "polilab-migrations-"));
  temporary.push(folder);
  cpSync(path.join(process.cwd(), "drizzle"), folder, { recursive: true });
  const file = path.join(folder, "meta/_journal.json");
  const journal = JSON.parse(readFileSync(file, "utf8")) as { entries: unknown[] };
  expect(journal.entries.length).toBeGreaterThan(count);
  writeFileSync(file, JSON.stringify({ ...journal, entries: journal.entries.slice(0, count) }));
  return folder;
}

describe("upgrading a database that already holds assignments", () => {
  it("adds the reading setting: hidden, except in copies of the lab that reads a figure off the reading", async () => {
    const { db, client } = openDb(":memory:");
    await migrate(db, { migrationsFolder: firstMigrations(2) });
    await client.executeMultiple(`
      INSERT INTO users (id, email, name, password_hash, role, created_at) VALUES ('u', 'i@test.edu', 'I', 'x', 'instructor', 0);
      INSERT INTO courses (id, instructor_id, title, dataset_id, join_code, created_at) VALUES ('c', 'u', 'Course', 'cps2024', 'ABC1234', 0);
      INSERT INTO assignments (id, course_id, template_id, dataset_id, title, content, keys, created_at, updated_at) VALUES
        ('a-blank', 'c', NULL, 'cps2024', 'Blank', '{"sections":[]}', '{}', 0, 0),
        ('b-crosstabs', 'c', 'lab-04-crosstabs', 'cps2024', 'Crosstabs', '{"sections":[]}', '{}', 0, 0),
        ('c-margins', 'c', 'lab-03-samples-and-weights', 'cps2024', 'Margins', '{"sections":[]}', '{}', 0, 0);
    `);

    await migrateDb(db);
    const rows = await db.select({ id: assignments.id, showReadings: assignments.showReadings }).from(assignments).orderBy(asc(assignments.id));
    expect(rows).toEqual([
      { id: "a-blank", showReadings: false },
      { id: "b-crosstabs", showReadings: false },
      { id: "c-margins", showReadings: true },
    ]);

    // Applying the migrations again changes nothing, including a choice the instructor has made since.
    await client.execute("UPDATE assignments SET show_readings = 0 WHERE id = 'c-margins'");
    await migrateDb(db);
    expect((await db.select({ showReadings: assignments.showReadings }).from(assignments).orderBy(asc(assignments.id))).map((row) => row.showReadings)).toEqual([false, false, false]);
  });
});
