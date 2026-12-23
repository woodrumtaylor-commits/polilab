/**
 * Creates the demo course: one instructor, 14 students and assignments with realistic submissions.
 *
 *   npm run db:seed            (uses DATABASE_URL, or the local .data/polilab.db)
 *
 * Safe to run again: it deletes and recreates only the demo accounts (@polilab.test) and what belongs to them.
 * Do not run it against a database with real students: the demo password is public.
 */
import "./lib/allow-server-only";
import { databaseSettings, getDb } from "../src/lib/db/client";
import { DEMO_EMAILS, DEMO_PASSWORD } from "../src/lib/server/demo";
import { buildDemoCourse } from "./lib/demo-course";

async function main() {
  const course = await buildDemoCourse(await getDb());
  const { url } = databaseSettings();
  console.log(`
Demo data is ready (${url.startsWith("file:") ? url : new URL(url).host}).

  Course      ${course.title} (join code ${course.joinCode}), ${course.students} students, ${course.assignments} assignments
  Instructor  ${DEMO_EMAILS.instructor}
  Student     ${DEMO_EMAILS.student}
  Password    ${DEMO_PASSWORD}   (every demo account)

Set DEMO_MODE=1 to show one-click demo sign-in on /login.
`);
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error);
    process.exit(1);
  },
);
