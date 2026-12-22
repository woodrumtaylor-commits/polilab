import "server-only";
import { and, eq } from "drizzle-orm";
import { hashPassword, MAX_PASSWORD_LENGTH, verifyAgainstDecoy, verifyPassword } from "@/lib/auth/password";
import { deleteUserSessions } from "@/lib/auth/session";
import { forgiveAttempt, registerAttempt } from "@/lib/auth/throttle";
import type { DB } from "@/lib/db/client";
import { enrollments, users, type Role } from "@/lib/db/schema";
import { AppError, isUniqueViolation } from "./errors";
import { newId } from "./ids";
import { findJoinableCourse } from "./enrollment";
import { emailSchema, nameSchema, newPasswordSchema, parse } from "./schemas";

const EMAIL_TAKEN = "There is already an account with this email address. Sign in instead.";
const BAD_LOGIN = "That email and password do not match an account.";
const TOO_MANY = "Too many sign-in attempts. Wait 15 minutes and try again.";

export interface AccountInput {
  name: unknown;
  email: unknown;
  password: unknown;
}

/** Never put the raw password in an error message or log. */
async function newUserRow(input: AccountInput, role: Role, now: Date) {
  const name = parse(nameSchema, input.name);
  const email = parse(emailSchema, input.email);
  const password = parse(newPasswordSchema, input.password);
  return { id: newId(), name, email, passwordHash: await hashPassword(password), role, createdAt: now };
}

async function assertEmailFree(db: DB, email: unknown): Promise<void> {
  const [taken] = await db.select({ id: users.id }).from(users).where(eq(users.email, parse(emailSchema, email))).limit(1);
  if (taken) throw new AppError("conflict", EMAIL_TAKEN);
}

/**
 * Creates an instructor account. When INSTRUCTOR_SIGNUP_CODE is set, the same code must be entered:
 * instructors can read lab answer keys, so a deployment may not want to let anyone sign up as one.
 */
export async function createInstructor(db: DB, input: AccountInput & { accessCode?: unknown }, now = new Date()): Promise<{ id: string }> {
  const required = process.env.INSTRUCTOR_SIGNUP_CODE;
  if (required && String(input.accessCode ?? "").trim() !== required) {
    throw new AppError("forbidden", "That instructor access code is not right. Ask whoever runs this site for the current one.");
  }
  await assertEmailFree(db, input.email);
  const row = await newUserRow(input, "instructor", now);
  try {
    await db.insert(users).values(row);
  } catch (error) {
    if (isUniqueViolation(error)) throw new AppError("conflict", EMAIL_TAKEN);
    throw error;
  }
  return { id: row.id };
}

/** Creates a student account and enrols it in the course with this join code, or does neither. */
export async function createStudent(
  db: DB,
  input: AccountInput & { joinCode: unknown },
  now = new Date(),
): Promise<{ id: string; courseId: string }> {
  const course = await findJoinableCourse(db, input.joinCode);
  if (!course) throw new AppError("not_found", "No open course uses that code. Check it with your instructor.");
  await assertEmailFree(db, input.email);
  const row = await newUserRow(input, "student", now);
  try {
    await db.batch([
      db.insert(users).values(row),
      db.insert(enrollments).values({ id: newId(), courseId: course.id, studentId: row.id, createdAt: now }),
    ]);
  } catch (error) {
    if (isUniqueViolation(error)) throw new AppError("conflict", EMAIL_TAKEN);
    throw error;
  }
  return { id: row.id, courseId: course.id };
}

/** Checks an e-mail and password. Every failure gives the same message, whether or not the account exists. */
export async function authenticate(
  db: DB,
  input: { email: unknown; password: unknown },
  address: string,
  now = new Date(),
): Promise<{ id: string; role: Role; mustChangePassword: boolean }> {
  const email = emailSchema.safeParse(input.email);
  const password = typeof input.password === "string" ? input.password : "";
  if (!email.success || password === "" || password.length > MAX_PASSWORD_LENGTH) throw new AppError("invalid", BAD_LOGIN);
  if (!(await registerAttempt(db, email.data, address, now))) throw new AppError("rate_limited", TOO_MANY);

  const [user] = await db.select().from(users).where(eq(users.email, email.data)).limit(1);
  const correct = user ? await verifyPassword(password, user.passwordHash) : await verifyAgainstDecoy(password);
  if (!user || !correct) throw new AppError("invalid", BAD_LOGIN);

  await forgiveAttempt(db, email.data, address);
  return { id: user.id, role: user.role, mustChangePassword: user.mustChangePassword };
}

export async function changeName(db: DB, actor: { id: string }, name: unknown): Promise<void> {
  await db.update(users).set({ name: parse(nameSchema, name) }).where(eq(users.id, actor.id));
}

/** Changes the password and signs the user out everywhere except the session identified by `keepToken`. */
export async function changePassword(
  db: DB,
  actor: { id: string },
  input: { currentPassword: unknown; newPassword: unknown },
  keepToken?: string,
): Promise<void> {
  const next = parse(newPasswordSchema, input.newPassword);
  const current = typeof input.currentPassword === "string" ? input.currentPassword.slice(0, MAX_PASSWORD_LENGTH + 1) : "";
  const [user] = await db.select().from(users).where(eq(users.id, actor.id)).limit(1);
  if (!user || !(await verifyPassword(current, user.passwordHash))) throw new AppError("invalid", "Your current password is not right.");
  if (next === current) throw new AppError("invalid", "Choose a password that is different from your current one.");
  const updated = await db
    .update(users)
    .set({ passwordHash: await hashPassword(next), mustChangePassword: false })
    // Fails if an instructor reset the password while this request was running.
    .where(and(eq(users.id, user.id), eq(users.passwordHash, user.passwordHash)))
    .returning({ id: users.id });
  if (updated.length === 0) throw new AppError("conflict", "Your password was just changed somewhere else. Sign in again.");
  await deleteUserSessions(db, user.id, keepToken);
}
