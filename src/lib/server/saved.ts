import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import type { DB } from "@/lib/db/client";
import { savedAnalyses } from "@/lib/db/schema";
import type { AnalysisSpec } from "@/lib/stats/types";
import type { Actor } from "./access";
import { AppError, notFoundError } from "./errors";
import { newId } from "./ids";
import { analysisSpecSchema, parse } from "./schemas";

const MAX_SAVED = 500;
const titleSchema = z.string().trim().min(1, "Give this analysis a title.").max(200, "Titles can be at most 200 characters.");

export interface SavedAnalysisView {
  id: string;
  title: string;
  spec: AnalysisSpec;
  createdAt: Date;
}

export async function saveAnalysis(
  db: DB,
  actor: Actor,
  input: { title: unknown; spec: unknown },
  now = new Date(),
): Promise<SavedAnalysisView> {
  const view = { id: newId(), title: parse(titleSchema, input.title), spec: parse(analysisSpecSchema, input.spec), createdAt: now };
  if ((await db.$count(savedAnalyses, eq(savedAnalyses.userId, actor.id))) >= MAX_SAVED) {
    throw new AppError("conflict", `You can keep at most ${MAX_SAVED} saved analyses. Delete some first.`);
  }
  await db.insert(savedAnalyses).values({ ...view, userId: actor.id });
  return view;
}

/** Newest first. */
export async function listSavedAnalyses(db: DB, actor: Actor): Promise<SavedAnalysisView[]> {
  return db
    .select({ id: savedAnalyses.id, title: savedAnalyses.title, spec: savedAnalyses.spec, createdAt: savedAnalyses.createdAt })
    .from(savedAnalyses)
    .where(eq(savedAnalyses.userId, actor.id))
    .orderBy(desc(savedAnalyses.createdAt));
}

export async function deleteSavedAnalysis(db: DB, actor: Actor, id: string): Promise<void> {
  const deleted = await db
    .delete(savedAnalyses)
    .where(and(eq(savedAnalyses.id, id), eq(savedAnalyses.userId, actor.id)))
    .returning({ id: savedAnalyses.id });
  if (deleted.length === 0) throw notFoundError("saved analysis");
}
