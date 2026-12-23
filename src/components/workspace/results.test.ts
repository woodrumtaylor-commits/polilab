import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { loadDatasetFromDir } from "@/lib/data/load-node";
import { interpret } from "@/lib/interpret";
import { GOLDEN_CASES } from "@/lib/interpret/golden-cases";
import { runAnalysis } from "@/lib/stats";
import { LoadedAnalysisView } from "./analysis-view";
import { Results } from "./results";

const mini = loadDatasetFromDir(path.join(process.cwd(), "tests/fixtures/mini"));
const cases = Object.entries(GOLDEN_CASES).map(([name, spec]) => ({ name, spec }));

/** What a reader sees: tags and Markdown marks removed, entities decoded. */
function seen(text: string): string {
  return text
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/[*`\\]/g, "")
    .replace(/\s+/g, "");
}

const NOTE = "Saying what this shows is your job here.";

describe.each(cases)("the results panel: $name", ({ spec }) => {
  const result = runAnalysis(mini, spec);
  const reading = interpret(result, mini);
  const sentences = [reading.headline, ...reading.details, ...reading.cautions];
  const render = (showReading?: boolean) => renderToStaticMarkup(createElement(Results, { result, dataset: mini, stale: false, showReading }));

  it("shows the whole reading unless told otherwise", () => {
    const html = render();
    expect(html).toContain("data-reading");
    expect(html).toContain("What this shows</h2>");
    expect(html).not.toContain(NOTE);
    // Every sentence is found, which is what makes the next test mean something.
    for (const sentence of sentences) expect(seen(html), sentence).toContain(seen(sentence));
  });

  it("leaves every sentence of the reading out when it is hidden, and keeps the rest", () => {
    const html = render(false);
    expect(html).not.toContain("data-reading");
    expect(html).not.toContain("What this shows</h2>");
    expect(html).toContain(NOTE);
    for (const sentence of sentences) expect(seen(html), sentence).not.toContain(seen(sentence));
    // The chart, the table and the folds are the same in both modes.
    const rest = (markup: string) => markup.slice(markup.indexOf("Download PNG"));
    expect(rest(html)).toContain("<table");
    expect(rest(html)).toContain("Technical details");
    expect(rest(html)).toContain("R code");
    expect(rest(html)).toBe(rest(render(true)));
  });
});

describe.each(cases)("an attached analysis: $name", ({ spec }) => {
  const { headline } = interpret(runAnalysis(mini, spec), mini);
  const render = (showReading: boolean) => renderToStaticMarkup(createElement(LoadedAnalysisView, { dataset: mini, spec, showReading }));

  it("comes with its headline for an instructor, and without it for a student whose readings are hidden", () => {
    const shown = render(true);
    const hidden = render(false);
    expect(seen(shown)).toContain(seen(headline));
    expect(shown).toContain("data-reading");
    expect(seen(hidden)).not.toContain(seen(headline));
    expect(hidden).not.toContain("data-reading");
    expect(hidden).toContain("<table");
    expect(shown.replace(/<div data-reading[\s\S]*?<\/div>/, "")).toBe(hidden);
  });
});
