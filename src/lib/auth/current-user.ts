import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { SESSION_COOKIE } from "@/lib/config";
import { getDb, hasUsableDatabase } from "@/lib/db/client";
import type { Role } from "@/lib/db/schema";
import { homeFor, localPath } from "./paths";
import { createSession, deleteSession, getSessionUser, type CurrentUser } from "./session";

export type { CurrentUser } from "./session";

/** Request header set by src/proxy.ts so guards know which page to return to after signing in. */
export const PATH_HEADER = "x-polilab-path";

export async function getSessionToken(): Promise<string | null> {
  return (await cookies()).get(SESSION_COOKIE)?.value ?? null;
}

/** The signed-in user or null. Looked up once per request. Nobody is signed in while no database is connected. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = await getSessionToken();
  return token && hasUsableDatabase() ? getSessionUser(await getDb(), token) : null;
});

/**
 * Any signed-in user; otherwise redirects to /login and back afterwards.
 * Someone using a temporary password is sent to /account until they have chosen their own.
 */
export async function requireUser(options: { allowTemporaryPassword?: boolean } = {}): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) {
    const next = localPath((await headers()).get(PATH_HEADER));
    redirect(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
  }
  if (user.mustChangePassword && !options.allowTemporaryPassword) redirect("/account");
  return user;
}

async function requireRole(role: Role): Promise<CurrentUser> {
  const user = await requireUser();
  if (user.role !== role) redirect(homeFor(user.role));
  return user;
}

/** Call at the top of every /instructor page (a layout check alone does not protect its pages). */
export const requireInstructor = () => requireRole("instructor");

/** Call at the top of every /student page (a layout check alone does not protect its pages). */
export const requireStudent = () => requireRole("student");

/** Server actions only: starts a session and sets the cookie. */
export async function startSession(userId: string): Promise<void> {
  const db = await getDb();
  const previous = await getSessionToken();
  if (previous) await deleteSession(db, previous);
  const { token, expiresAt } = await createSession(db, userId);
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

/** Server actions only: ends the session on the server and clears the cookie. */
export async function endSession(): Promise<void> {
  const token = await getSessionToken();
  if (token) await deleteSession(await getDb(), token);
  (await cookies()).delete(SESSION_COOKIE);
}
