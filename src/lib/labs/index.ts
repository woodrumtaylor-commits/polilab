import "server-only";
import type { LabTemplate, LabTemplateSummary } from "@/lib/assignments/types";
import { LIBRARY } from "./library.generated";
import { sampleLab } from "./templates/sample";

/**
 * The built-in lab library. Server-only: templates carry answer keys.
 * LIBRARY is generated from ./definitions by `npx tsx scripts/build-labs.ts`; see docs/LABS.md.
 * `sampleLab` is a test fixture and stays out of it.
 */
const ALL: LabTemplate[] = [...LIBRARY, sampleLab];

function summarize(template: LabTemplate): LabTemplateSummary {
  const questions = template.content.sections.flatMap((section) => section.questions);
  return {
    id: template.id,
    order: template.order,
    title: template.title,
    summary: template.summary,
    objectives: template.objectives,
    topics: template.topics,
    estimatedMinutes: template.estimatedMinutes,
    dataset: template.dataset,
    description: template.description,
    showReadings: template.showReadings,
    questionCount: questions.length,
    totalPoints: questions.reduce((sum, question) => sum + question.points, 0),
  };
}

/** Labs offered to instructors, in suggested course order. No content or keys. */
export function listLabTemplates(): LabTemplateSummary[] {
  return [...LIBRARY].sort((a, b) => a.order - b.order).map(summarize);
}

/** A full template including keys (also resolves the test fixture). Never send the result to a student. */
export function getLabTemplate(id: string): LabTemplate | undefined {
  return ALL.find((template) => template.id === id);
}
