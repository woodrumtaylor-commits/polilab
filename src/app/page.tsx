import Link from "next/link";
import { BarChart3, BookOpenCheck, CheckCircle2, Code2, Laptop, MessageSquareText } from "lucide-react";
import { datasetSize, publicDatasets } from "@/components/marketing/datasets";
import { Showcase } from "@/components/marketing/showcase";
import { SiteFooter } from "@/components/marketing/site-footer";
import { SiteHeader } from "@/components/marketing/site-header";
import { ButtonLink, Card } from "@/components/ui";
import { APP_NAME } from "@/lib/config";
import { datasetCsvPath } from "@/lib/rcode";
import { listLabTemplates } from "@/lib/labs";

const textLink = "font-medium text-brand-700 underline underline-offset-2 hover:text-brand-900";
const container = "mx-auto w-full max-w-6xl px-4 sm:px-6";

const STUDENT_POINTS = [
  { icon: Laptop, title: "Nothing to install", text: "Open a link in a web browser, on a laptop or a phone. No license keys, no lab computers." },
  { icon: BarChart3, title: "Data already loaded", text: "Real 2024 election data, labelled and weighted. Pick variables and the table and chart appear." },
  { icon: MessageSquareText, title: "A reading of every result", text: "Plain English says what the numbers show, how strong the pattern is, and what not to conclude." },
  { icon: BookOpenCheck, title: "Feedback on labs", text: "Automatically graded questions are marked as soon as the lab is submitted." },
];

/** Shown until the built-in lab library has entries. */
const SYLLABUS = [
  "Measurement",
  "Describing variables",
  "Sampling and weights",
  "Cross-tabulations",
  "Controlled comparisons",
  "Chi-square",
  "Comparing means",
  "Correlation",
  "Regression",
  "Logistic regression",
];

const INSTRUCTOR_POINTS = [
  { title: "Automatic grading", text: "Numeric, multiple-choice and analysis questions are graded on submission. You grade written answers yourself." },
  { title: "Gradebook with CSV export", text: "Scores by student and assignment, ready to download into your own spreadsheet." },
  { title: "Item analysis", text: "See which questions the class struggled with, and decide what to go over again." },
  { title: "Your settings", text: "Set due dates, limit attempts and choose when students see the correct answers." },
];

const FAQ = [
  {
    q: "Does it replace R or Stata?",
    a: "It can replace the software lab in an introductory methods course. It is not a general statistics package: it covers descriptive statistics, cross-tabulations, comparisons of means, correlation, and linear and logistic regression. Students who go on can take the R code and the data with them. It does not produce Stata code.",
  },
  {
    q: "What data does it use?",
    a: "Preloaded public U.S. government data about the 2024 election: a person-level extract of the Census Bureau's voting survey and a table of the 50 states and DC. The voting survey does not ask which party or candidate people chose. You cannot upload your own data.",
  },
  {
    q: "How is it graded?",
    a: "Numeric answers are compared with the correct value within a set tolerance, multiple-choice answers with the key, and analysis questions on how the analysis was set up. Written answers wait for the instructor. You can override a score.",
  },
  {
    q: "Can I write my own assignments?",
    a: "Yes. Write one from a blank assignment, or start from a lab in the library, and edit the questions and settings before you publish it.",
  },
  {
    q: "What about student privacy?",
    a: "An account holds a name, an email address, a password (stored only as a hash) and course work. Exploring the data needs no account. This is a prototype, so do not put real student records in it yet.",
  },
];

function SectionHeading({ id, eyebrow, title, children }: { id: string; eyebrow: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="max-w-3xl">
      <p className="text-sm font-semibold text-brand-700">{eyebrow}</p>
      <h2 id={id} className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
        {title}
      </h2>
      {children ? <p className="mt-3 text-slate-600">{children}</p> : null}
    </div>
  );
}

export default function Home() {
  const labs = listLabTemplates();
  const datasets = publicDatasets();
  // Wording about ready-made labs follows what the library actually holds when the page is built.
  const hasLabs = labs.length > 0;

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main>
        <section className={`${container} py-16 sm:py-24`}>
          <p className="text-sm font-semibold text-brand-700">For research methods courses in political science</p>
          <h1 className="mt-4 max-w-4xl text-4xl leading-tight font-semibold tracking-tight text-balance text-slate-900 sm:text-5xl lg:text-6xl">
            A statistics lab for methods courses that runs in the browser
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-relaxed text-slate-600">
            With {APP_NAME}, students analyze real election data with nothing to install, read what each result means in plain English, and complete labs that are
            graded automatically.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <ButtonLink href="/explore" className="!h-12 !px-6 !text-base">
              Try it now, no account needed
            </ButtonLink>
            <ButtonLink href="/signup" variant="secondary" className="!h-12 !px-6 !text-base">
              Create a course
            </ButtonLink>
          </div>
          <p className="mt-4 text-sm text-slate-600">
            Students join from the link their instructor gives them, or{" "}
            <Link href="/join" className={textLink}>
              enter a course code
            </Link>
            .
          </p>
        </section>

        <Showcase />

        <section aria-labelledby="students-heading" className="border-y border-slate-200 bg-white py-16 sm:py-24">
          <div className={container}>
            <SectionHeading id="students-heading" eyebrow="For students" title="Time goes into the reasoning, not the software" />
            <ul className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
              {STUDENT_POINTS.map(({ icon: Icon, title, text }) => (
                <li key={title}>
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 font-semibold text-slate-900">{title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="instructors" aria-labelledby="instructors-heading" className={`${container} py-16 sm:py-24`}>
          <SectionHeading
            id="instructors-heading"
            eyebrow="For instructors"
            title={hasLabs ? "Labs that follow the methods syllabus, and grade themselves where they can" : "Assignments that grade themselves where they can"}
          >
            Create a course, share the join code, and {hasLabs ? "assign a ready-made lab or write your own" : "write assignments for your students"}.
          </SectionHeading>
          <div className="mt-10 grid gap-8 lg:grid-cols-5">
            <Card className="p-6 lg:col-span-2">
              <h3 className="font-semibold text-slate-900">{hasLabs ? "Ready-made labs" : "Topics of a standard methods course"}</h3>
              <ol className="mt-4 divide-y divide-slate-100 text-sm text-slate-700">
                {(hasLabs ? labs.map((lab) => lab.title) : SYLLABUS).map((title, i) => (
                  <li key={title} className="flex gap-3 py-2">
                    <span aria-hidden="true" className="tabular w-5 shrink-0 text-right font-semibold text-brand-700">
                      {i + 1}
                    </span>
                    {title}
                  </li>
                ))}
              </ol>
            </Card>
            <ul className="grid content-start gap-4 sm:grid-cols-2 lg:col-span-3">
              {INSTRUCTOR_POINTS.map((point) => (
                <li key={point.title}>
                  <Card className="h-full p-6">
                    <h3 className="font-semibold text-slate-900">{point.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600">{point.text}</p>
                  </Card>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby="checks-heading" className="border-y border-slate-200 bg-white py-16 sm:py-24">
          <div className={`${container} grid gap-12 lg:grid-cols-2`}>
            <div>
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                <Code2 className="h-5 w-5" aria-hidden="true" />
              </span>
              <h2 id="checks-heading" className="mt-4 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
                From clicks to code
              </h2>
              <p className="mt-3 text-slate-600">
                Every result comes with an R script that reproduces it, and each dataset can be downloaded as a CSV file. Students can start by pointing and
                clicking, then run the same analysis in R when they are ready for it.
              </p>
              <p className="mt-3 text-slate-600">
                Unweighted analyses use base R. Weighted analyses use R&rsquo;s <code className="rounded bg-slate-100 px-1 font-mono text-sm">survey</code> package.
              </p>
            </div>
            <div id="accuracy">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              </span>
              <h2 className="mt-4 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">Checked against R</h2>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-slate-600">
                <li>
                  Automated tests compare the statistics engine with R on a set of analyses of every kind, each weighted and unweighted, using a small synthetic
                  survey built for testing.
                </li>
                <li>The R figures come from running the same scripts students are shown, so the tests cover the code as well as the numbers.</li>
                <li>Estimates, standard errors and test statistics must agree to within one part in a million.</li>
                <li>The reference for weighted results is the survey package with a design that uses the weights only.</li>
              </ul>
              <p className="mt-4 rounded-lg bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-950">
                <strong className="font-semibold">A limit worth knowing.</strong> For the Census voting survey, margins of error use the weights but not the
                survey&rsquo;s clustered design, so they are narrower than the ones the Census Bureau publishes.
              </p>
            </div>
          </div>
        </section>

        <section aria-labelledby="data-heading" className={`${container} py-16 sm:py-24`}>
          <SectionHeading id="data-heading" eyebrow="The data" title="Public data, ready to analyze">
            Built from U.S. government files and compared with published figures.{" "}
            <Link href="/data" className={textLink}>
              Read how the datasets were built and checked
            </Link>
            .
          </SectionHeading>
          <ul className="mt-10 grid gap-6 md:grid-cols-2">
            {datasets.map(({ summary, meta }) => (
              <li key={summary.id}>
                <Card className="flex h-full flex-col p-6">
                  <h3 className="font-semibold text-slate-900">{summary.title}</h3>
                  <p className="tabular mt-1 text-sm font-medium text-brand-700">{datasetSize(meta)}</p>
                  <p className="mt-3 flex-1 text-sm leading-relaxed text-slate-600">{summary.description}</p>
                  <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm">
                    <Link href={`/explore?dataset=${summary.id}`} className={textLink}>
                      Explore {summary.shortTitle}
                    </Link>
                    <Link href={`/data#${summary.id}`} className={textLink}>
                      About {summary.shortTitle}
                    </Link>
                    <a href={datasetCsvPath(summary.id)} download className={textLink}>
                      Download {summary.shortTitle} (CSV)
                    </a>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="pricing-heading" className="border-y border-slate-200 bg-white py-16 sm:py-20">
          <div className={container}>
            <SectionHeading id="pricing-heading" eyebrow="Pricing" title="Free during the pilot">
              There is nothing to pay and no payment form. The planned model afterward is either a per-student fee each semester or a department license.
            </SectionHeading>
          </div>
        </section>

        <section id="faq" aria-labelledby="faq-heading" className={`${container} py-16 sm:py-24`}>
          <SectionHeading id="faq-heading" eyebrow="FAQ" title="Common questions" />
          <div className="mt-8 max-w-3xl divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white shadow-sm">
            {FAQ.map(({ q, a }) => (
              <details key={q} className="group">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 font-medium text-slate-900 [&::-webkit-details-marker]:hidden">
                  <h3>{q}</h3>
                  <span aria-hidden="true" className="text-xl leading-none text-slate-500 group-open:rotate-45">
                    +
                  </span>
                </summary>
                <p className="px-5 pb-5 text-sm leading-relaxed text-slate-600">{a}</p>
              </details>
            ))}
          </div>
          <div className="mt-12 flex flex-col gap-3 sm:flex-row">
            <ButtonLink href="/explore">Try it now, no account needed</ButtonLink>
            <ButtonLink href="/signup" variant="secondary">
              Create a course
            </ButtonLink>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
