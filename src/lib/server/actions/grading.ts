"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { GradeResult } from "@/lib/assignments/types";
import { gradeQuestion } from "../grading";
import type { ActionResult } from "../result";
import { runAs } from "../run";
import { idSchema, parse } from "../schemas";

const gradeSchema = z.object({
  questionId: z.string().min(1).max(100),
  manualScore: z.number("Enter a score.").nullable(),
  comment: z.string().max(5000, "Comments can be at most 5,000 characters.").optional(),
});

/** `manualScore: null` removes the instructor's score; leave `comment` out to keep the current one. */
export async function gradeQuestionAction(
  submissionId: string,
  input: { questionId: string; manualScore: number | null; comment?: string },
): Promise<ActionResult<{ result: GradeResult }>> {
  return runAs("instructor", async ({ db, user }) => {
    const result = await gradeQuestion(db, user, parse(idSchema, submissionId), parse(gradeSchema, input));
    revalidatePath("/instructor", "layout");
    return { result };
  });
}
