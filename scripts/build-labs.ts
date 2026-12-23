/**
 * Rebuilds the lab library's answer keys from the datasets in public/datasets:
 *
 *   npx tsx scripts/build-labs.ts           write src/lib/labs/library.generated.ts
 *   npx tsx scripts/build-labs.ts --print   also print every lab with its answer key, for proofreading
 *
 * Fails when the data no longer support a question (see docs/LABS.md).
 */
import { writeFileSync } from "node:fs";
import path from "node:path";
import { loadPublicDataset } from "../src/lib/data/load-node";
import { buildLibrary, generatedSource } from "../src/lib/labs/authoring/build";
import { printLab } from "./labs/print";

const root = process.cwd();
const labs = buildLibrary((id) => loadPublicDataset(id, root));
const file = path.join(root, "src/lib/labs/library.generated.ts");
writeFileSync(file, generatedSource(labs));

for (const { template } of labs) {
  if (process.argv.includes("--print")) console.log(printLab(template));
  const questions = template.content.sections.flatMap((section) => section.questions);
  const count = (type: string) => questions.filter((question) => question.type === type).length;
  const points = questions.reduce((sum, question) => sum + question.points, 0);
  const letters = Object.values(template.keys).map((key) => (key.type === "choice" ? key.optionId : "")).join("");
  console.log(
    `${template.order}. ${template.title} (${template.dataset}): ${questions.length} questions ` +
      `(${count("numeric")} numeric, ${count("choice")} choice, ${count("analysis")} analysis, ${count("text")} text), ` +
      `${points} points, ${template.estimatedMinutes} min; correct options ${letters}`,
  );
}
console.log(`Wrote ${path.relative(root, file)}.`);
