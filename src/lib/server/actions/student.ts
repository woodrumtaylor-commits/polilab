"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Answers } from "@/lib/assignments/types";
import { joinCourse } from "../enrollment";
import type { ActionResult } from "../result";
import { runAs } from "../run";
import { idSchema, parse } from "../schemas";
import { saveDraft, submitAttempt, type StudentAssignmentView } from "../student";

const attemptSchema = z.int().min(1);

export async function joinCourseAction(joinCode: string): Promise<ActionResult<{ courseId: string }>> {
  return runAs("student", async ({ db, user }) => {
    const result = await joinCourse(db, user, joinCode);
    revalidatePath("/student", "layout");
    return result;
  });
}

/**
 * Autosave. `attempt` is `currentAttempt` from the assignment view; `answers` replaces what was saved before.
 * Does not refresh the page, so it never disturbs someone who is typing.
 */
export async function saveDraftAction(assignmentId: string, attempt: number, answers: Answers): Promise<ActionResult<{ savedAt: string }>> {
  return runAs("student", ({ db, user }) =>
    saveDraft(db, user, parse(idSchema, assignmentId), { attempt: parse(attemptSchema, attempt), answers }),
  );
}

/** Submits for grading. Returns the refreshed assignment; the new attempt is the last one in `view.attempts`. */
export async function submitAttemptAction(
  assignmentId: string,
  attempt: number,
  answers: Answers,
): Promise<ActionResult<{ view: StudentAssignmentView }>> {
  return runAs("student", async ({ db, user }) => {
    const view = await submitAttempt(db, user, parse(idSchema, assignmentId), { attempt: parse(attemptSchema, attempt), answers });
    revalidatePath("/student", "layout");
    return { view };
  });
}
