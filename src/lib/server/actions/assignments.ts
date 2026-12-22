"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { AnswerKeys, AssignmentContent, AssignmentSettings } from "@/lib/assignments/types";
import {
  createAssignmentFromTemplate,
  createBlankAssignment,
  deleteAssignment,
  publishAssignment,
  reorderAssignments,
  setAssignmentDataset,
  unpublishAssignment,
  updateAssignmentContent,
  updateAssignmentSettings,
} from "../assignments";
import type { ActionResult } from "../result";
import { runAs } from "../run";
import { idSchema, parse } from "../schemas";

const refresh = () => revalidatePath("/instructor", "layout");

export async function createAssignmentFromTemplateAction(
  courseId: string,
  templateId: string,
): Promise<ActionResult<{ assignmentId: string }>> {
  return runAs("instructor", async ({ db, user }) => {
    const { id } = await createAssignmentFromTemplate(db, user, parse(idSchema, courseId), parse(idSchema, templateId));
    refresh();
    return { assignmentId: id };
  });
}

export async function createBlankAssignmentAction(courseId: string, title?: string): Promise<ActionResult<{ assignmentId: string }>> {
  return runAs("instructor", async ({ db, user }) => {
    const { id } = await createBlankAssignment(db, user, parse(idSchema, courseId), { title });
    refresh();
    return { assignmentId: id };
  });
}

export async function updateAssignmentSettingsAction(assignmentId: string, settings: AssignmentSettings): Promise<ActionResult> {
  return runAs("instructor", async ({ db, user }) => {
    await updateAssignmentSettings(db, user, parse(idSchema, assignmentId), settings);
    refresh();
    return {};
  });
}

/** Only for a draft that no student has started (`canChangeDataset`). The answer keys are kept: they need checking afterwards. */
export async function setAssignmentDatasetAction(assignmentId: string, datasetId: string): Promise<ActionResult> {
  return runAs("instructor", async ({ db, user }) => {
    await setAssignmentDataset(db, user, parse(idSchema, assignmentId), datasetId);
    refresh();
    return {};
  });
}

/** Saves questions and keys together. `regraded` is the number of submitted attempts whose result changed. */
export async function updateAssignmentContentAction(
  assignmentId: string,
  content: AssignmentContent,
  keys: AnswerKeys,
): Promise<ActionResult<{ regraded: number }>> {
  return runAs("instructor", async ({ db, user }) => {
    const result = await updateAssignmentContent(db, user, parse(idSchema, assignmentId), { content, keys });
    refresh();
    return result;
  });
}

export async function setAssignmentPublishedAction(assignmentId: string, published: boolean): Promise<ActionResult> {
  return runAs("instructor", async ({ db, user }) => {
    const change = parse(z.boolean(), published) ? publishAssignment : unpublishAssignment;
    await change(db, user, parse(idSchema, assignmentId));
    refresh();
    return {};
  });
}

/** Fails when students have submitted work unless `deleteWork` is true: ask the instructor to confirm first. */
export async function deleteAssignmentAction(assignmentId: string, options: { deleteWork?: boolean } = {}): Promise<ActionResult> {
  return runAs("instructor", async ({ db, user }) => {
    const checked = parse(z.object({ deleteWork: z.boolean().optional() }), options);
    await deleteAssignment(db, user, parse(idSchema, assignmentId), checked);
    refresh();
    return {};
  });
}

/** `orderedIds` lists every assignment of the course once, in the new order. */
export async function reorderAssignmentsAction(courseId: string, orderedIds: string[]): Promise<ActionResult> {
  return runAs("instructor", async ({ db, user }) => {
    await reorderAssignments(db, user, parse(idSchema, courseId), parse(z.array(idSchema).max(500), orderedIds));
    refresh();
    return {};
  });
}
