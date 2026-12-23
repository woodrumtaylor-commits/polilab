import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadDatasetFromDir } from "@/lib/data/load-node";
import { runAnalysis, summarizeSpec } from "@/lib/stats";
import { GOLDEN_CASES } from "./golden-cases";
import { interpret } from "./index";
import { expectWellFormed } from "./test-helpers";

const mini = loadDatasetFromDir(path.join(process.cwd(), "tests/fixtures/mini"));

/** After an intended wording change: npx vitest run src/lib/interpret -u, then review the diff of __golden__. */
describe("golden readings", () => {
  for (const [name, spec] of Object.entries(GOLDEN_CASES)) {
    it(name, async () => {
      const reading = interpret(runAnalysis(mini, spec), mini);
      expectWellFormed(reading, name);
      const text = [
        summarizeSpec(spec, mini),
        `HEADLINE\n${reading.headline}`,
        `DETAILS\n${reading.details.join("\n\n")}`,
        `CAUTIONS\n${reading.cautions.map((caution) => `- ${caution}`).join("\n")}`,
      ].join("\n\n");
      await expect(`${text}\n`).toMatchFileSnapshot(`./__golden__/${name}.txt`);
    });
  }
});
