import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SESSION_COOKIE } from "@/lib/config";

/* Drives the real server actions with a fake request: only next/headers, next/navigation and next/cache are replaced. */

const jar = vi.hoisted(() => new Map<string, { value: string; options?: Record<string, unknown> }>());
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)!.value } : undefined),
    set: (name: string, value: string, options: Record<string, unknown>) => void jar.set(name, { value, options }),
    delete: (name: string) => void jar.delete(name),
  }),
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => { throw new Error(`REDIRECT ${to}`); },
  notFound: () => { throw new Error("NOT_FOUND"); },
  unstable_rethrow: (error: unknown) => { if (error instanceof Error && error.message.startsWith("REDIRECT")) throw error; },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

process.env.DATABASE_URL = `file:${path.join(mkdtempSync(path.join(tmpdir(), "polilab-")), "test.db")}`;
const account = await import("./account");
const courses = await import("./courses");
const assignments = await import("./assignments");
const student = await import("./student");
const grading = await import("./grading");
const saved = await import("./saved");

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
};
let n = 0;
const person = () => ({ name: "Pat", email: `pat${++n}@test.edu`, password: "password-1" });
beforeEach(() => jar.clear());

describe("server actions", () => {
  it("refuse signed-out callers", async () => {
    const calls = [
      courses.createCourseAction({ title: "x" }),
      courses.setTemporaryPasswordAction("c", "s"),
      assignments.deleteAssignmentAction("a", { deleteWork: true }),
      assignments.updateAssignmentContentAction("a", { sections: [] }, {}),
      grading.gradeQuestionAction("s", { questionId: "q", manualScore: 1 }),
      student.saveDraftAction("a", 1, {}),
      student.submitAttemptAction("a", 1, {}),
      student.joinCourseAction("CODE"),
      saved.listSavedAnalysesAction(),
    ];
    for (const result of await Promise.all(calls)) expect(result).toEqual({ ok: false, error: expect.stringContaining("Sign in") });
  });

  it("sign up, set a hardened cookie, sign out, sign in, and check roles", async () => {
    const teacher = person();
    await expect(account.signUpInstructorAction(null, form(teacher))).rejects.toThrow("REDIRECT /instructor");
    expect(jar.get(SESSION_COOKIE)!.options).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/" });
    const created = await courses.createCourseAction({ title: "Methods" });
    if (!created.ok) throw new Error(created.error);
    expect(await courses.createCourseAction({ title: "" })).toEqual({ ok: false, error: "Enter a course title." });
    expect(await courses.createCourseAction(null as never)).toMatchObject({ ok: false });
    const lab = await assignments.createAssignmentFromTemplateAction(created.courseId, "sample-orientation");
    if (!lab.ok) throw new Error(lab.error);
    expect(await assignments.setAssignmentPublishedAction(lab.assignmentId, true)).toEqual({ ok: true });

    const old = jar.get(SESSION_COOKIE)!.value;
    await expect(account.logoutAction()).rejects.toThrow("REDIRECT /login");
    jar.set(SESSION_COOKIE, { value: old }); // replaying the old cookie does not work
    expect(await courses.updateCourseAction(created.courseId, { title: "Hacked" })).toMatchObject({ ok: false });
    jar.clear();

    const pupil = person();
    await expect(account.signUpStudentAction(null, form({ ...pupil, joinCode: created.joinCode }))).rejects.toThrow(`REDIRECT /student/courses/${created.courseId}`);
    expect(await courses.updateCourseAction(created.courseId, { title: "Hacked" })).toEqual({ ok: false, error: "Only instructors can do that." });
    expect(await student.submitAttemptAction(lab.assignmentId, "1" as never, {})).toMatchObject({ ok: false });
    expect(await student.submitAttemptAction(lab.assignmentId, 1, { q1: { type: "numeric", value: 1500 } })).toMatchObject({ ok: true, view: { attemptsUsed: 1 } });

    jar.clear();
    const bad = await account.loginAction(null, form({ ...pupil, password: "wrong-password" }));
    expect(bad).toMatchObject({ ok: false, values: { email: pupil.email } });
    expect(JSON.stringify(bad)).not.toContain("wrong-password");
    await expect(account.loginAction(null, form({ ...pupil, next: "//evil.example" }))).rejects.toThrow("REDIRECT /student");
  });

  it("keep demo sign-in off unless DEMO_MODE is 1", async () => {
    expect(await account.demoLoginAction(null, form({ role: "instructor" }))).toMatchObject({ ok: false, error: expect.stringContaining("turned off") });
    expect(jar.size).toBe(0);
  });
});
