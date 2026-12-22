import "server-only";
import { notFound, unstable_rethrow } from "next/navigation";
import { getCurrentUser, type CurrentUser } from "@/lib/auth/current-user";
import { getDb, type DB } from "@/lib/db/client";
import type { Role } from "@/lib/db/schema";
import { AppError } from "./errors";
import type { ActionResult } from "./result";

const UNEXPECTED = "Something went wrong on our side. Please try again.";

/** Turns a thrown error into a message. Unexpected errors are logged and never shown. */
export function errorMessage(error: unknown): string {
  unstable_rethrow(error); // redirect() and notFound() work by throwing
  if (error instanceof AppError) return error.message;
  console.error(error);
  return UNEXPECTED;
}

/**
 * Runs a server action for the signed-in user. Actions are public endpoints, so the user always comes from
 * the session and the role is checked here; the data functions then check ownership of each record.
 */
export async function runAs<T extends object>(
  role: Role | "any",
  run: (context: { db: DB; user: CurrentUser }) => Promise<T>,
): Promise<ActionResult<T>> {
  try {
    const user = await getCurrentUser();
    if (!user) throw new AppError("unauthenticated", "You have been signed out. Sign in again to continue.");
    if (user.mustChangePassword) throw new AppError("forbidden", "Choose a new password on your account page first.");
    if (role !== "any" && user.role !== role) {
      throw new AppError("forbidden", role === "instructor" ? "Only instructors can do that." : "Only students can do that.");
    }
    return { ok: true, ...(await run({ db: await getDb(), user })) };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

/** For pages: shows the 404 page when a query says a record does not exist or belongs to someone else. */
export async function orNotFound<T>(query: Promise<T>): Promise<T> {
  try {
    return await query;
  } catch (error) {
    if (error instanceof AppError && error.code === "not_found") notFound();
    throw error;
  }
}
