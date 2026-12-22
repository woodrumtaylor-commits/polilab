import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { SESSION_DAYS } from "@/lib/config";
import type { DB } from "@/lib/db/client";
import { sessions, users } from "@/lib/db/schema";
import { authenticate, changePassword, createInstructor, createStudent } from "@/lib/server/accounts";
import { createCourse } from "@/lib/server/courses";
import { addUser, later, T0, testDb } from "@/lib/server/test-helpers";
import { hashPassword, verifyPassword } from "./password";
import { safeNext } from "./paths";
import { createSession, deleteSession, getSessionUser } from "./session";
import { LOGIN_LIMITS } from "./throttle";

let db: DB;
beforeEach(async () => {
  db = await testDb();
});

describe("passwords", () => {
  it("hashes with a fresh salt and verifies", async () => {
    const [a, b] = await Promise.all([hashPassword("correct horse"), hashPassword("correct horse")]);
    expect(a).not.toBe(b);
    expect(a).not.toContain("correct");
    expect(await verifyPassword("correct horse", a)).toBe(true);
    expect(await verifyPassword("Correct horse", a)).toBe(false);
    expect(await verifyPassword("", a)).toBe(false);
  });
  it.each(["", "x", "scrypt$1$2$3", "scrypt$a$b$c$ZA$ZA", "scrypt$3$8$1$YWJj$" + "A".repeat(43), "bcrypt$32768$8$3$YWJj$YWJj"])(
    "rejects a damaged hash: %s",
    async (stored) => {
      expect(await verifyPassword("anything", stored)).toBe(false);
    },
  );
});

describe("sessions", () => {
  it("finds the user by token, stores only a hash, and never returns the password hash", async () => {
    const ann = await addUser(db, "student", "Ann");
    const { token } = await createSession(db, ann.id, T0);
    const [row] = await db.select().from(sessions);
    expect(row.id).not.toBe(token);
    expect(await getSessionUser(db, token, T0)).toEqual({ id: ann.id, name: "Ann", email: ann.email, role: "student", mustChangePassword: false });
    expect(await getSessionUser(db, row.id, T0)).toBeNull(); // the stored hash is not a usable token
    expect(await getSessionUser(db, "", T0)).toBeNull();
  });
  it("expires", async () => {
    const ann = await addUser(db, "student", "Ann");
    const { token } = await createSession(db, ann.id, T0);
    expect(await getSessionUser(db, token, later(SESSION_DAYS - 0.001))).not.toBeNull();
    expect(await getSessionUser(db, token, later(SESSION_DAYS))).toBeNull();
    await createSession(db, ann.id, later(SESSION_DAYS + 1)); // also clears expired rows
    expect(await db.$count(sessions)).toBe(1);
  });
  it("ends on sign-out", async () => {
    const ann = await addUser(db, "student", "Ann");
    const { token } = await createSession(db, ann.id, T0);
    await deleteSession(db, token);
    expect(await getSessionUser(db, token, T0)).toBeNull();
  });
});

const form = (overrides = {}) => ({ name: "Ada", email: "Ada@Example.EDU ", password: "longenough", ...overrides });

describe("accounts", () => {
  it("creates an instructor with a lower-case email and signs in", async () => {
    const { id } = await createInstructor(db, form());
    const [row] = await db.select().from(users);
    expect(row).toMatchObject({ id, email: "ada@example.edu", role: "instructor" });
    expect(await authenticate(db, { email: "ADA@example.edu", password: "longenough" }, "ip")).toMatchObject({ id, role: "instructor" });
  });
  it("rejects bad input and duplicate emails", async () => {
    await expect(createInstructor(db, form({ password: "short" }))).rejects.toThrow("at least 8");
    await expect(createInstructor(db, form({ email: "nope" }))).rejects.toThrow("valid email");
    await expect(createInstructor(db, form({ name: "  " }))).rejects.toThrow("name");
    await expect(createInstructor(db, form({ email: undefined }))).rejects.toThrow("email");
    await createInstructor(db, form());
    await expect(createInstructor(db, form({ email: "ada@example.edu" }))).rejects.toMatchObject({ code: "conflict" });
  });
  it("lets only one of two simultaneous sign-ups win", async () => {
    const outcomes = await Promise.allSettled([createInstructor(db, form()), createInstructor(db, form())]);
    expect(outcomes.map((o) => o.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect((outcomes.find((o) => o.status === "rejected") as PromiseRejectedResult).reason).toMatchObject({ code: "conflict" });
  });
  it("asks for the access code when one is configured", async () => {
    process.env.INSTRUCTOR_SIGNUP_CODE = "opensesame";
    try {
      await expect(createInstructor(db, form())).rejects.toMatchObject({ code: "forbidden" });
      await createInstructor(db, { ...form(), accessCode: "opensesame" });
    } finally {
      delete process.env.INSTRUCTOR_SIGNUP_CODE;
    }
  });
  it("creates a student only with a valid course code, and never half an account", async () => {
    const teacher = await addUser(db, "instructor", "Teacher");
    const course = await createCourse(db, teacher, { title: "C", datasetId: "mini" });
    await expect(createStudent(db, { ...form(), joinCode: "WRONG" })).rejects.toMatchObject({ code: "not_found" });
    await expect(createStudent(db, { ...form({ email: teacher.email }), joinCode: course.joinCode })).rejects.toMatchObject({ code: "conflict" });
    expect(await db.$count(users)).toBe(1);
    const typed = ` ${course.joinCode.slice(0, 3).toLowerCase()}-${course.joinCode.slice(3)}`;
    expect(await createStudent(db, { ...form(), joinCode: typed })).toMatchObject({ courseId: course.id });
    expect((await db.select().from(users).where(eq(users.email, "ada@example.edu")))[0].role).toBe("student");
  });
  it("gives the same message for an unknown account and a wrong password", async () => {
    await createInstructor(db, form());
    const wrong = await authenticate(db, { email: "ada@example.edu", password: "wrongwrong" }, "ip").catch((e) => e);
    const unknown = await authenticate(db, { email: "nobody@example.edu", password: "wrongwrong" }, "ip").catch((e) => e);
    expect(wrong.message).toBe(unknown.message);
    expect(wrong.code).toBe(unknown.code);
  });
  it("throttles repeated failures, also when sent in parallel, and recovers after the window", async () => {
    await createInstructor(db, form());
    const attempt = (password: string, address = "1.1.1.1", now = T0) => authenticate(db, { email: "ada@example.edu", password }, address, now);
    const outcomes = await Promise.allSettled(Array.from({ length: LOGIN_LIMITS.emailAndAddress + 2 }, () => attempt("wrongwrong")));
    const codes = outcomes.map((o) => (o as PromiseRejectedResult).reason.code);
    expect(codes.filter((code) => code === "rate_limited")).toHaveLength(2);
    await expect(attempt("longenough")).rejects.toMatchObject({ code: "rate_limited" });
    await expect(attempt("longenough", "2.2.2.2")).resolves.toBeDefined(); // the owner, elsewhere, is not locked out
    await expect(attempt("longenough", "1.1.1.1", new Date(T0.getTime() + 16 * 60_000))).resolves.toBeDefined();
  });
  it("forgets failures after a successful sign-in", async () => {
    await createInstructor(db, form());
    const attempt = (password: string) => authenticate(db, { email: "ada@example.edu", password }, "ip", T0);
    for (let round = 0; round < 2; round++) {
      for (let i = 0; i < LOGIN_LIMITS.emailAndAddress - 1; i++) await attempt("wrongwrong").catch(() => {});
      await expect(attempt("longenough")).resolves.toBeDefined();
    }
  });
  it("changes the password only with the current one, and signs out other devices", async () => {
    const { id } = await createInstructor(db, form());
    const here = await createSession(db, id);
    const elsewhere = await createSession(db, id);
    await expect(changePassword(db, { id }, { currentPassword: "nope", newPassword: "another-one" }, here.token)).rejects.toMatchObject({ code: "invalid" });
    await expect(changePassword(db, { id }, { currentPassword: "longenough", newPassword: "short" }, here.token)).rejects.toThrow("at least 8");
    await changePassword(db, { id }, { currentPassword: "longenough", newPassword: "another-one" }, here.token);
    expect(await getSessionUser(db, here.token)).not.toBeNull();
    expect(await getSessionUser(db, elsewhere.token)).toBeNull();
    await expect(authenticate(db, { email: "ada@example.edu", password: "longenough" }, "ip")).rejects.toThrow();
    await expect(authenticate(db, { email: "ada@example.edu", password: "another-one" }, "ip")).resolves.toBeDefined();
  });
});

describe("return paths after sign-in", () => {
  it.each([
    ["/student/courses/1?x=2", "student", "/student/courses/1?x=2"],
    ["/join/ABC", "student", "/join/ABC"],
    ["/instructor", "student", "/student"],
    ["/student", "instructor", "/instructor"],
    ["/studentX", "student", "/student"],
    ["/student/../instructor", "student", "/student"],
    ["//evil.example", "student", "/student"],
    ["/\\evil.example", "student", "/student"],
    ["/.//evil.example/student", "student", "/student"],
    ["/\t/evil.example", "student", "/student"],
    ["https://evil.example/student", "student", "/student"],
    ["javascript:alert(1)", "student", "/student"],
    [undefined, "student", "/student"],
    [["/student/x"], "student", "/student"],
  ] as const)("%j for a %s goes to %s", (next, role, expected) => {
    expect(safeNext(next, role)).toBe(expected);
  });
});
