import Link from "next/link";
import { ButtonLink, Card, Markdown } from "@/components/ui";
import { loadPublicDataset } from "@/lib/data/load-node";
import { interpret } from "@/lib/interpret";
import { generateRCode } from "@/lib/rcode";
import { runAnalysis } from "@/lib/stats";
import { SHOWCASE } from "./showcase-config";

/** Lines of the generated script worth showing in a short excerpt: loading, design, table and test. */
const KEY_R = /^(library\(|d <- read\.csv|design <- |tab <- |round\(|test <- )/;

/** Runs the example analysis. Returns null when it cannot, so the page renders without it. */
function compute() {
  try {
    const { spec, plotCode } = SHOWCASE;
    const dataset = loadPublicDataset(spec.dataset, process.cwd());
    const result = runAnalysis(dataset, spec);
    const row = result.table.rowCats.findIndex((category) => category.code === plotCode);
    if (row < 0) return null;
    const bars = result.table.colCats.map((category, i) => ({ label: category.label, percent: result.table.colPercent[row][i] }));
    if (bars.some((bar) => !Number.isFinite(bar.percent))) return null;
    const excerpt = generateRCode(spec, dataset)
      .split("\n")
      .filter((line) => KEY_R.test(line))
      .map((line) => line.replace(/\s+#.*$/, ""));
    return {
      dataset,
      result,
      bars,
      overall: result.table.rowTotals[row].percent,
      reading: interpret(result, dataset),
      excerpt: excerpt.join("\n"),
    };
  } catch (error) {
    console.warn("Landing page example left out:", error);
    return null;
  }
}

export function Showcase() {
  const data = compute();
  if (!data) return null;
  const { dataset, result, bars, overall, reading, excerpt } = data;
  const { spec } = SHOWCASE;
  const query = `?dataset=${spec.dataset}&a=crosstab&row=${spec.row}&col=${spec.col}${spec.weighted ? "" : "&weights=off"}`;
  const percent = (value: number) => `${value.toFixed(1)}%`;

  return (
    <section aria-labelledby="example-heading" className="mx-auto w-full max-w-6xl px-4 pb-16 sm:px-6 sm:pb-24">
      <p className="text-sm font-semibold text-brand-700">A worked example, computed from the data</p>
      <h2 id="example-heading" className="mt-2 max-w-3xl text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
        {SHOWCASE.question}
      </h2>
      <p className="mt-2 max-w-3xl text-slate-600">This is what a student sees: a chart, a reading in plain English, and the R code that reproduces it.</p>

      <Card className="mt-8 overflow-hidden">
        <div className="grid lg:grid-cols-2">
          <figure className="min-w-0 p-5 sm:p-8">
            <table className="w-full border-collapse text-sm">
              <caption className="mb-4 text-left text-base font-semibold text-slate-900">{SHOWCASE.chartTitle}</caption>
              <thead className="sr-only">
                <tr>
                  <th scope="col">{result.col.label}</th>
                  <th scope="col">Percent</th>
                </tr>
              </thead>
              <tbody>
                {bars.map((bar) => (
                  <tr key={bar.label}>
                    <th scope="row" className="w-px py-1.5 pr-3 text-left font-normal whitespace-nowrap text-slate-700">
                      {bar.label}
                    </th>
                    <td className="py-1.5">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 border-l border-slate-300">
                          <div className="h-5 rounded-r bg-brand-600" style={{ width: `${bar.percent}%` }} />
                        </div>
                        <span className="tabular w-12 text-right font-semibold text-slate-900">{percent(bar.percent)}</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <figcaption className="mt-4 text-xs leading-relaxed text-slate-600">
              All adult citizens: {percent(overall)}. N = {result.sample.nValid.toLocaleString("en-US")}, {result.sample.weighted ? "weighted" : "unweighted"}. A missing
              answer counts as not voting, as in the Census Bureau&rsquo;s published rates. Source:{" "}
              <Link href="/data" className="underline underline-offset-2 hover:text-slate-900">
                {dataset.meta.shortTitle}
              </Link>
              .
            </figcaption>
          </figure>

          <div className="min-w-0 border-t border-slate-200 bg-slate-50/60 p-5 sm:p-8 lg:border-t-0 lg:border-l">
            <h3 className="text-sm font-semibold text-slate-600">What this shows</h3>
            <p className="mt-2 text-lg leading-snug font-semibold tracking-tight text-slate-900">{reading.headline}</p>
            <div className="mt-4 space-y-3">
              {reading.details.slice(0, 2).map((detail) => (
                <Markdown key={detail}>{detail}</Markdown>
              ))}
            </div>
            {reading.cautions[0] ? (
              <div className="mt-4 rounded-lg bg-amber-50 px-4 py-3">
                <p className="text-sm font-semibold text-amber-900">Keep in mind</p>
                <Markdown className="mt-1 !text-amber-950">{reading.cautions[0]}</Markdown>
              </div>
            ) : null}
          </div>
        </div>

        {excerpt ? (
          <div className="border-t border-slate-200 p-5 sm:p-8">
            <h3 className="text-sm font-semibold text-slate-900">The same analysis in R</h3>
            <p className="mt-1 text-sm text-slate-600">Key lines from the generated script. The full version also labels the categories and handles missing answers.</p>
            <pre tabIndex={0} aria-label="Excerpt of the R code" className="mt-3 overflow-x-auto rounded-lg bg-slate-900 p-4 text-[13px] leading-relaxed text-slate-100">
              <code className="font-mono">{excerpt}</code>
            </pre>
          </div>
        ) : null}
      </Card>

      <div className="mt-6">
        <ButtonLink href={`/explore${query}`} variant="secondary">
          Open this example in the workspace
        </ButtonLink>
      </div>
    </section>
  );
}
