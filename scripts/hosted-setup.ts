/**
 * Runs before `next build` on a host (see vercel.json):
 *
 *   npm run build:hosted
 *
 * With a hosted database connected, it applies the migrations, so a broken migration stops the deployment
 * instead of reaching visitors. In demo mode (DEMO_MODE=1) it also rebuilds the demo course, so every
 * production deployment starts with a fresh one. Only the demo accounts are replaced.
 *
 * Without a hosted database it does nothing. The public pages still work, and the sign-in pages say that
 * accounts are not set up yet.
 */
import "./lib/allow-server-only";
import { databaseSettings, getDb, isHostedDatabase } from "../src/lib/db/client";
import { isDemoMode } from "../src/lib/server/demo";
import { buildDemoCourse } from "./lib/demo-course";

async function main() {
  // A preview build may share the production database: it must not reset the demo course there.
  const environment = process.env.VERCEL_ENV ?? "production";
  if (environment !== "production") {
    console.log(`hosted-setup: skipped for a ${environment} build.`);
    return;
  }
  if (!isHostedDatabase()) {
    console.log("hosted-setup: no hosted database is connected, so accounts are switched off in this deployment.");
    return;
  }
  const started = Date.now();
  const db = await getDb();
  console.log(`hosted-setup: the database at ${new URL(databaseSettings().url).host} is up to date.`);
  if (isDemoMode()) {
    const course = await buildDemoCourse(db);
    console.log(`hosted-setup: rebuilt the demo course (${course.students} students, ${course.assignments} assignments).`);
  }
  console.log(`hosted-setup: done in ${((Date.now() - started) / 1000).toFixed(1)} s.`);
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error("hosted-setup failed:", error);
    process.exit(1);
  },
);
