"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { endSession, getCurrentUser, getSessionToken, startSession } from "@/lib/auth/current-user";
import { homeFor, safeNext } from "@/lib/auth/paths";
import { getDb } from "@/lib/db/client";
import { users } from "@/lib/db/schema";
import { authenticate, changeName, changePassword, createInstructor, createStudent } from "../accounts";
import { DEMO_EMAILS, isDemoMode } from "../demo";
import { joinCourse } from "../enrollment";
import { AppError } from "../errors";
import type { FormState } from "../result";
import { errorMessage, runAs } from "../run";

const text = (form: FormData, name: string): string => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

/** Runs an account form. On success it returns the path to go to; redirect() must be called outside try/catch. */
async function submitForm(form: FormData, run: () => Promise<string>): Promise<FormState> {
  let destination: string;
  try {
    destination = await run();
  } catch (error) {
    return { ok: false, error: errorMessage(error), values: { name: text(form, "name"), email: text(form, "email") } };
  }
  redirect(destination);
}

/** The visitor's network address, used only to throttle sign-ins. Trustworthy behind a proxy that sets the header (as Vercel does). */
async function clientAddress(): Promise<string> {
  const list = await headers();
  return (list.get("x-forwarded-for")?.split(",")[0] ?? list.get("x-real-ip") ?? "unknown").trim().slice(0, 64);
}

/** Fields: email, password, next (optional return path). */
export async function loginAction(_state: FormState, form: FormData): Promise<FormState> {
  return submitForm(form, async () => {
    const user = await authenticate(
      await getDb(),
      { email: text(form, "email"), password: text(form, "password") },
      await clientAddress(),
    );
    await startSession(user.id);
    return user.mustChangePassword ? "/account" : safeNext(text(form, "next"), user.role);
  });
}

/** Fields: role ("instructor" or "student"). Works only when DEMO_MODE=1. */
export async function demoLoginAction(_state: FormState, form: FormData): Promise<FormState> {
  return submitForm(form, async () => {
    if (!isDemoMode()) throw new AppError("forbidden", "Demo sign-in is turned off.");
    const role = text(form, "role") === "instructor" ? "instructor" : "student";
    const db = await getDb();
    const [user] = await db.select({ id: users.id }).from(users).where(eq(users.email, DEMO_EMAILS[role])).limit(1);
    if (!user) throw new AppError("not_found", "The demo accounts have not been created yet. Run: npm run db:seed");
    await startSession(user.id);
    return homeFor(role);
  });
}

export async function logoutAction(): Promise<void> {
  await endSession();
  redirect("/login");
}

/** Fields: name, email, password, accessCode (only when INSTRUCTOR_SIGNUP_CODE is set). */
export async function signUpInstructorAction(_state: FormState, form: FormData): Promise<FormState> {
  return submitForm(form, async () => {
    const { id } = await createInstructor(await getDb(), {
      name: text(form, "name"),
      email: text(form, "email"),
      password: text(form, "password"),
      accessCode: text(form, "accessCode"),
    });
    await startSession(id);
    return "/instructor";
  });
}

/** Creates a student account enrolled in the course. Fields: joinCode, name, email, password. */
export async function signUpStudentAction(_state: FormState, form: FormData): Promise<FormState> {
  return submitForm(form, async () => {
    const { id, courseId } = await createStudent(await getDb(), {
      joinCode: text(form, "joinCode"),
      name: text(form, "name"),
      email: text(form, "email"),
      password: text(form, "password"),
    });
    await startSession(id);
    return `/student/courses/${courseId}`;
  });
}

/** For a student who is already signed in. Fields: joinCode. */
export async function joinCourseFormAction(_state: FormState, form: FormData): Promise<FormState> {
  const result = await runAs("student", ({ db, user }) => joinCourse(db, user, text(form, "joinCode")));
  if (!result.ok) return result;
  revalidatePath("/student", "layout");
  redirect(`/student/courses/${result.courseId}`);
}

/** Fields: name. */
export async function changeNameAction(_state: FormState, form: FormData): Promise<FormState> {
  const result = await runAs("any", async ({ db, user }) => {
    await changeName(db, user, text(form, "name"));
    return { message: "Your name has been updated." };
  });
  if (result.ok) revalidatePath("/account");
  return result;
}

/** Fields: currentPassword, newPassword, confirmPassword. Also allowed with a temporary password. */
export async function changePasswordAction(_state: FormState, form: FormData): Promise<FormState> {
  try {
    const user = await getCurrentUser();
    if (!user) throw new AppError("unauthenticated", "You have been signed out. Sign in again to continue.");
    const newPassword = text(form, "newPassword");
    if (newPassword !== text(form, "confirmPassword")) throw new AppError("invalid", "The two new passwords do not match.");
    await changePassword(
      await getDb(),
      user,
      { currentPassword: text(form, "currentPassword"), newPassword },
      (await getSessionToken()) ?? undefined,
    );
    revalidatePath("/account");
    return { ok: true, message: "Your password has been changed. Any other devices have been signed out." };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}
