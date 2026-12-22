"use server";

import type { AnalysisSpec } from "@/lib/stats/types";
import type { ActionResult } from "../result";
import { runAs } from "../run";
import { deleteSavedAnalysis, listSavedAnalyses, saveAnalysis, type SavedAnalysisView } from "../saved";
import { idSchema, parse } from "../schemas";

/* These do not refresh the page: the workspace keeps its own list, and /explore holds unsaved work. */

export async function saveAnalysisAction(title: string, spec: AnalysisSpec): Promise<ActionResult<{ saved: SavedAnalysisView }>> {
  return runAs("any", async ({ db, user }) => ({ saved: await saveAnalysis(db, user, { title, spec }) }));
}

export async function listSavedAnalysesAction(): Promise<ActionResult<{ saved: SavedAnalysisView[] }>> {
  return runAs("any", async ({ db, user }) => ({ saved: await listSavedAnalyses(db, user) }));
}

export async function deleteSavedAnalysisAction(id: string): Promise<ActionResult> {
  return runAs("any", async ({ db, user }) => {
    await deleteSavedAnalysis(db, user, parse(idSchema, id));
    return {};
  });
}
