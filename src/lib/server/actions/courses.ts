"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  createCourse,
  regenerateJoinCode,
  removeStudent,
  setCourseArchived,
  setTemporaryPassword,
  updateCourse,
} from "../courses";
import type { ActionResult } from "../result";
import { runAs } from "../run";
import { idSchema, parse } from "../schemas";

const refresh = () => revalidatePath("/instructor", "layout");

export async function createCourseAction(input: {
  title: string;
  term?: string;
  datasetId?: string;
}): Promise<ActionResult<{ courseId: string; joinCode: string }>> {
  return runAs("instructor", async ({ db, user }) => {
    const { title, term, datasetId } = parse(looseInput, input);
    const course = await createCourse(db, user, { title, term, datasetId });
    refresh();
    return { courseId: course.id, joinCode: course.joinCode };
  });
}

export async function updateCourseAction(courseId: string, input: { title: string; term?: string }): Promise<ActionResult> {
  return runAs("instructor", async ({ db, user }) => {
    const { title, term } = parse(looseInput, input);
    await updateCourse(db, user, parse(idSchema, courseId), { title, term });
    refresh();
    return {};
  });
}

export async function setCourseArchivedAction(courseId: string, archived: boolean): Promise<ActionResult> {
  return runAs("instructor", async ({ db, user }) => {
    await setCourseArchived(db, user, parse(idSchema, courseId), parse(z.boolean(), archived));
    refresh();
    return {};
  });
}

export async function regenerateJoinCodeAction(courseId: string): Promise<ActionResult<{ joinCode: string }>> {
  return runAs("instructor", async ({ db, user }) => {
    const joinCode = await regenerateJoinCode(db, user, parse(idSchema, courseId));
    refresh();
    return { joinCode };
  });
}

export async function removeStudentAction(courseId: string, studentId: string): Promise<ActionResult> {
  return runAs("instructor", async ({ db, user }) => {
    await removeStudent(db, user, parse(idSchema, courseId), parse(idSchema, studentId));
    refresh();
    return {};
  });
}

/** Returns the new temporary password. It cannot be looked up later: show it until the instructor dismisses it. */
export async function setTemporaryPasswordAction(
  courseId: string,
  studentId: string,
): Promise<ActionResult<{ temporaryPassword: string }>> {
  return runAs("instructor", async ({ db, user }) => ({
    temporaryPassword: await setTemporaryPassword(db, user, parse(idSchema, courseId), parse(idSchema, studentId)),
  }));
}

/** Only checks that the argument is an object; the data functions validate each field. */
const looseInput = z.object({ title: z.unknown(), term: z.unknown().optional(), datasetId: z.unknown().optional() });
