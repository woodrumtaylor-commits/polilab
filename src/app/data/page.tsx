import type { Metadata } from "next";
import Link from "next/link";
import { datasetSize, publicDatasets } from "@/components/marketing/datasets";
import { SiteFooter } from "@/components/marketing/site-footer";
import { SiteHeader } from "@/components/marketing/site-header";
import { ButtonLink, Card, Table, Td, Th } from "@/components/ui";
import type { MeasurementLevel } from "@/lib/data/types";
import { datasetCsvPath } from "@/lib/rcode";

export const metadata: Metadata = {
  title: "About the data",
  description: "The datasets students analyze: every variable, the survey weights, sources, licenses, how they were checked and what their limits are.",
};

const LEVELS: Record<MeasurementLevel, string> = {
  nominal: "Categories with no order",
  ordinal: "Categories in order",
  interval: "Numbers",
};

const textLink = "font-medium text-brand-700 underline underline-offset-2 hover:text-brand-900";

const LIMITS = [
  {
    title: "Margins of error are too narrow for the voting survey",
    text: "The app uses the survey weights but not the clustered sample design. For national turnout, the Census Bureau's published standard error is about 1.5 times the app's. Treat borderline results with caution.",
  },
  {
    title: "Voting is what people said, not a voter-file record",
    text: "Turnout and registration are survey answers, sometimes given by another member of the household. A variable records which respondents answered for themselves.",
  },
  {
    title: "Two turnout rates",
    text: "The variables ending in _census count a missing answer as “did not vote” or “not registered”, as the Census Bureau does. Use them to match published figures. The others leave missing answers out and give higher rates.",
  },
  {
    title: "No party or candidate choice",
    text: "The voting survey does not ask whom people voted for or which party they support. The state dataset has election results, but results for places cannot tell you how individuals voted.",
  },
  {
    title: "States are not people",
    text: "In the state dataset every state counts equally, whatever its size, and a relationship among states may not hold among the people in them.",
  },
  {
    title: "Some values are filled in or approximate",
    text: "The Census Bureau fills in missing demographic answers before release, most often family income (about 20% of people here). Years of schooling and income in dollars are approximations built from categories, and income is capped at $150,000.",
  },
  {
    title: "Who is left out",
    text: "The person-level data covers civilian U.S. citizens aged 18 or older. Noncitizens and members of the Armed Forces are not in it.",
  },
  {
    title: "One known mismatch",
    text: "Counts of widowed and married people differ slightly from the Census Bureau's published table (about 82,000 people nationally). The public file's own codes were kept.",
  },
];

export default function AboutDataPage() {
  const datasets = publicDatasets();
  return (
    <div className="min-h-screen">
      <SiteHeader current="/data" />
      <main className="mx-auto w-full max-w-5xl px-4 py-12 sm:px-6 sm:py-16">
        <h1 className="text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">About the data</h1>
        <p className="mt-3 max-w-2xl text-lg text-slate-600">What students analyze, where it comes from, how it was checked, and where to be careful.</p>
        <nav aria-label="On this page" className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm">
          {datasets.map(({ summary }) => (
            <a key={summary.id} href={`#${summary.id}`} className={textLink}>
              {summary.shortTitle}
            </a>
          ))}
          <a href="#checks" className={textLink}>
            How the data was checked
          </a>
          <a href="#limits" className={textLink}>
            Limits to know about
          </a>
        </nav>

        {datasets.map(({ summary, meta }) => (
          <section key={summary.id} id={summary.id} aria-labelledby={`${summary.id}-heading`} className="mt-12">
            <Card className="p-5 sm:p-8">
              <h2 id={`${summary.id}-heading`} className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
                {meta.title}
              </h2>
              <p className="tabular mt-1 text-sm font-medium text-brand-700">{datasetSize(meta)}</p>
              <p className="mt-4 max-w-3xl leading-relaxed text-slate-700">{meta.description}</p>
              <div className="mt-6 flex flex-wrap gap-3">
                <ButtonLink href={`/explore?dataset=${summary.id}`}>Explore {summary.shortTitle}</ButtonLink>
                <a href={datasetCsvPath(summary.id)} download className="inline-flex h-10 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 hover:bg-slate-50">
                  Download {summary.shortTitle} (CSV)
                </a>
              </div>

              <dl className="mt-8 grid gap-x-8 gap-y-6 border-t border-slate-200 pt-6 text-sm md:grid-cols-2">
                <div>
                  <dt className="font-semibold text-slate-900">Weight</dt>
                  <dd className="mt-1 leading-relaxed text-slate-600">
                    {meta.weights.length ? (
                      <>
                        {meta.weights.map((weight) => (
                          <span key={weight.name} className="block">
                            <code className="font-mono text-slate-800">{weight.name}</code>: {weight.label}.
                          </span>
                        ))}
                        <span className="mt-1 block">
                          A weight says how many people each respondent stands for, relative to the others, so that results better represent the whole population.
                        </span>
                      </>
                    ) : (
                      "No weight. Each row is a whole state (or DC) and counts once."
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold text-slate-900">Source</dt>
                  <dd className="mt-1 leading-relaxed text-slate-600">
                    {meta.sourceVersion ? <span className="block">{meta.sourceVersion}.</span> : null}
                    {meta.sourceUrl ? (
                      <a href={meta.sourceUrl} className={textLink}>
                        Original source for {summary.shortTitle}
                      </a>
                    ) : null}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="font-semibold text-slate-900">Cite it as</dt>
                  <dd className="mt-1 rounded-lg bg-slate-50 px-3 py-2 leading-relaxed break-words text-slate-700">{meta.citation}</dd>
                </div>
                <div className="min-w-0">
                  <dt className="font-semibold text-slate-900">License</dt>
                  <dd className="mt-1 leading-relaxed break-words text-slate-600">{meta.license}</dd>
                </div>
              </dl>

              <h3 className="mt-8 font-semibold text-slate-900">Variables by topic</h3>
              <div className="mt-3 divide-y divide-slate-200 rounded-lg border border-slate-200">
                {meta.topics.map((topic) => {
                  const variables = meta.variables.filter((variable) => variable.topic === topic.id);
                  return (
                    <details key={topic.id} className="group">
                      <summary className="flex cursor-pointer items-center gap-2 px-4 py-3 text-sm hover:bg-slate-50">
                        <span className="font-medium text-slate-900">{topic.label}</span>
                        <span className="text-slate-500">
                          {variables.length} {variables.length === 1 ? "variable" : "variables"}
                        </span>
                      </summary>
                      <div className="overflow-x-auto border-t border-slate-200">
                        <Table>
                          <caption className="sr-only">
                            {topic.label} variables in {summary.shortTitle}
                          </caption>
                          <thead>
                            <tr>
                              <Th scope="col">Variable</Th>
                              <Th scope="col" className="hidden sm:table-cell">
                                Name in the file
                              </Th>
                              <Th scope="col">Type of measure</Th>
                            </tr>
                          </thead>
                          <tbody>
                            {variables.map((variable) => (
                              <tr key={variable.name}>
                                <Td>
                                  {variable.label}
                                  <code className="mt-0.5 block font-mono text-xs break-all text-slate-500 sm:hidden">{variable.name}</code>
                                </Td>
                                <Td className="hidden font-mono text-xs sm:table-cell">{variable.name}</Td>
                                <Td>{LEVELS[variable.level]}</Td>
                              </tr>
                            ))}
                          </tbody>
                        </Table>
                      </div>
                    </details>
                  );
                })}
              </div>
            </Card>
          </section>
        ))}

        <section id="checks" aria-labelledby="checks-heading" className="mt-16">
          <h2 id="checks-heading" className="text-2xl font-semibold tracking-tight text-slate-900">
            How the data was built and checked
          </h2>
          <div className="mt-4 max-w-3xl space-y-4 leading-relaxed text-slate-700">
            <p>
              Both datasets are built by scripts from files published by the Census Bureau and the Federal Election Commission. The scripts relabel and recode the
              variables; the results are then compared with the figures those agencies publish.
            </p>
            <p>
              National turnout and registration reproduce the Census Bureau&rsquo;s published figures, as do its rates for groups such as age, sex and education.
              State turnout and registration match for all 50 states and DC, and the national vote totals and electoral votes match the Federal Election
              Commission&rsquo;s. Of 291 comparisons with published figures, 287 agree; the four that do not concern marital status, described below.
            </p>
            <p>
              Some variables, among them veteran status, family income and hours worked, have not been compared with a published figure. Weighted percentages and
              means from the app were also recomputed independently in Python. Standard errors and tests are checked separately{" "}
              <Link href="/#accuracy" className={textLink}>
                against R
              </Link>
              .
            </p>
          </div>
        </section>

        <section id="limits" aria-labelledby="limits-heading" className="mt-16">
          <h2 id="limits-heading" className="text-2xl font-semibold tracking-tight text-slate-900">
            Limits a careful instructor should know
          </h2>
          <ul className="mt-6 grid gap-4 md:grid-cols-2">
            {LIMITS.map((limit) => (
              <li key={limit.title}>
                <Card className="h-full p-5">
                  <h3 className="font-semibold text-slate-900">{limit.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{limit.text}</p>
                </Card>
              </li>
            ))}
          </ul>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
