import type { LabTemplate } from "../../src/lib/assignments/types";

/** A lab as plain text, each question followed by its key: for proofreading. */
export function printLab(lab: LabTemplate): string {
  const lines = [`\n######## ${lab.order}. ${lab.title}`, lab.summary, ...lab.objectives.map((o) => `* ${o}`), "", lab.description];
  for (const section of lab.content.sections) {
    lines.push("", `=== ${section.title}`, section.body ?? "");
    for (const question of section.questions) {
      const key = lab.keys[question.id];
      lines.push("", `[${question.id}] (${question.type}, ${question.points}) ${question.prompt}`);
      if (question.hint) lines.push(`  hint: ${question.hint}`);
      if (question.type === "choice" && key.type === "choice") {
        lines.push(...question.options.map((o) => `  ${o.id === key.optionId ? "->" : "  "} ${o.id}) ${o.text}`));
      }
      if (key.type === "numeric") lines.push(`  KEY ${key.value} ± ${key.tolerance}${question.type === "numeric" && question.unit ? ` ${question.unit}` : ""}`);
      if (key.type === "analysis") lines.push(`  KEY ${JSON.stringify(key.requirement)}`);
      if (key.type === "text") lines.push(`  RUBRIC ${key.rubric}`, `  SAMPLE ${key.sampleAnswer}`);
      else if (key.explanation) lines.push(`  WHY ${key.explanation}`);
    }
  }
  return lines.join("\n");
}
