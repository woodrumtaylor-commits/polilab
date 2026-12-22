import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, lte, ne } from "drizzle-orm";
import { SESSION_DAYS } from "@/lib/config";
import type { DB } from "@/lib/db/client";
import { sessions, users, type Role } from "@/lib/db/schema";

/** The signed-in person. Safe to use anywhere on the server; never contains the password hash. */
export interface CurrentUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  /** Set after an instructor issued a temporary password. */
  mustChangePassword: boolean;
}

/** Only this hash is stored, so a leaked database does not contain usable session tokens. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Starts a session and returns the token for the cookie (the only place it exists). */
export async function createSession(db: DB, userId: string, now = new Date()): Promise<{ token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now.getTime() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await db.delete(sessions).where(lte(sessions.expiresAt, now));
  await db.insert(sessions).values({ id: hashToken(token), userId, expiresAt, createdAt: now });
  return { token, expiresAt };
}

export async function getSessionUser(db: DB, token: string, now = new Date()): Promise<CurrentUser | null> {
  if (!token) return null;
  const [user] = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      mustChangePassword: users.mustChangePassword,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.id, hashToken(token)), gt(sessions.expiresAt, now)))
    .limit(1);
  return user ?? null;
}

export async function deleteSession(db: DB, token: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.id, hashToken(token)));
}

/** Signs a user out everywhere, optionally keeping the session they are using now. */
export async function deleteUserSessions(db: DB, userId: string, exceptToken?: string): Promise<void> {
  await db
    .delete(sessions)
    .where(exceptToken ? and(eq(sessions.userId, userId), ne(sessions.id, hashToken(exceptToken))) : eq(sessions.userId, userId));
}
