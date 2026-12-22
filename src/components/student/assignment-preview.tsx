"use client";

import type { AssignmentContent } from "@/lib/assignments/types";

export interface AssignmentPreviewProps {
  title: string;
  description: string;
  /** The assignment's dataset: the workspace loads this one. */
  datasetId: string;
  /** Student-safe content: no answer keys. */
  content: AssignmentContent;
}

/**
 * What a student sees when doing an assignment, for an instructor to try out: the questions beside the
 * workspace, with every input working, but nothing is saved, submitted or graded.
 * Placeholder body; the real one shares the student assignment screen's components.
 */
export function AssignmentPreview({ title, content }: AssignmentPreviewProps) {
  const count = content.sections.reduce((sum, section) => sum + section.questions.length, 0);
  return (
    <p className="text-sm text-slate-600">
      Preview of “{title}” ({count} questions) is not available yet.
    </p>
  );
}
