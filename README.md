# PoliLab

A statistics lab for undergraduate research-methods courses in political science. It runs in the browser, so
there is nothing to install: students open a link, analyze real election data, read what each result means in
plain English, and complete labs that are graded automatically. Instructors get ten ready-made labs, an
assignment editor, and a gradebook.

**Status: working prototype.** Everything described here is built and tested, but it has not been used in a
classroom and is not hardened for production. See [Before real students use it](#before-real-students-use-it).

## Try it

Requires Node 22 or later.

```bash
npm install
npm run db:seed              # demo course: 1 instructor, 14 students, 10 labs, realistic submissions
DEMO_MODE=1 npm run dev      # http://localhost:3000
```

With `DEMO_MODE=1` the sign-in page has one-click buttons for the demo accounts:

| Role       | Email                          | Password       |
| ---------- | ------------------------------ | -------------- |
| Instructor | `demo.instructor@polilab.test` | `polilab-demo` |
| Student    | `demo.student@polilab.test`    | `polilab-demo` |

No configuration is needed locally: a SQLite database is created in `.data/`. The open workspace at `/explore`
needs no account.

## What is in it

**For students**

- An analysis workspace with five tools: describe one variable, crosstab (with a control variable), compare
  means, correlation with a scatterplot, and regression (linear and logistic). Survey weights and filters are
  one click.
- A plain-English reading of every result: what it shows, how strong it is, whether chance could explain it,
  and what not to conclude. The wording is rule-based, not AI-generated, so the same result always reads the
  same way. The rules are in [docs/READINGS.md](docs/READINGS.md).
- The R code behind every result, runnable against a CSV file of the same data.
- Assignments with the workspace beside the questions. Answers save as the student works, and an analysis is
  attached to a question with one button.

**For instructors**

- Ten labs that follow the usual methods syllabus, from reading a codebook to logistic regression: 121
  questions with keys, explanations and grading notes. See [docs/LABS.md](docs/LABS.md).
- Automatic grading of numeric, multiple-choice and "run this analysis" questions, and a queue for written
  answers.
- An editor to change a lab or write an assignment from blank. Changing an answer key regrades submitted work.
- Due dates, attempt limits, late work, and control over when students see correct answers.
- A switch on each assignment for the plain-English reading. It starts off, so that saying what a result shows
  is the student's work; the chart, the table and the statistics stay.
- Per-question results for the class, a gradebook, and CSV export.

## The data

Two datasets ship with the app, both built from U.S. government sources that are in the public domain:

| Dataset      | Rows                                | Source                                                                                                |
| ------------ | ----------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `cps2024`    | 72,590 adult citizens, 40 variables | Census Bureau, Current Population Survey, November 2024 Voting and Registration Supplement            |
| `states2024` | 50 states and DC, 25 variables      | FEC official 2024 presidential results, plus Census turnout, population, income and education figures |

How they were built, and the checks against published figures, are in [data-pipeline/](data-pipeline/README.md).
287 of 291 published comparisons match; the four misses are one small gap in marital status.

Three limits to know about:

- **Margins of error for the voting survey are too narrow.** The app uses the survey weights but not the
  survey's clustered design, so its standard errors are smaller than the Census Bureau's: about two thirds of
  the published size for national turnout. Lab 3 teaches this point.
- **The voting survey does not ask who people voted for.** Vote choice is only in the state-level file, where
  it describes states, not people.
- **Turnout is self-reported** and runs higher than official counts. The dataset has both the Census Bureau's
  convention and the share among people who answered, and Lab 3 compares them.

The Cooperative Election Study and the American National Election Studies are not included yet. CES was
planned for this version, but Harvard Dataverse was unavailable while it was built. ANES requires a free
account and has its own terms of use. The dataset format is documented in `src/lib/data/types.ts`. A new
dataset needs a build script like those in `data-pipeline/` and an entry in `src/lib/data/registry.ts`.

## How the numbers are checked

- **Against R.** The statistics engine is written in TypeScript and runs in the browser. Tests compare about
  4,500 values with R 4.3 and the `survey` package, weighted and unweighted, to a relative difference of one
  in a million. The R side runs the same scripts the app shows to students, so the generated code is tested
  too. See [tests/r-parity/](tests/r-parity/README.md).
- **Lab answer keys are computed, not typed.** `npm run labs:build` works every key, and every figure quoted
  in an explanation, out of the data. A test fails if the library is out of date.
- **End to end.** Playwright tests run the full loop in a real browser: an instructor creates a course and
  publishes a lab, a student joins, builds and attaches a table, submits and is graded, and the grade reaches
  the gradebook.

```bash
npm run lint
npm run typecheck
npm test                 # about 680 unit and parity tests; R is not needed
npm run test:e2e         # builds the app and drives it with Chromium
```

## How it is built

Next.js 16 (App Router), React 19, TypeScript and Tailwind 4. Data is stored with Drizzle ORM on libSQL: a
SQLite file locally, Turso in production. Charts are hand-written SVG. There is no AI service and no other
external service at run time.

| Folder                     | What it holds                                           |
| -------------------------- | ------------------------------------------------------- |
| `src/lib/stats`            | The statistics engine                                   |
| `src/lib/rcode`            | The R code generator                                    |
| `src/lib/interpret`        | The plain-English readings                              |
| `src/lib/assignments`      | Question types and the grader                           |
| `src/lib/labs`             | The lab library (`definitions/` is the source)          |
| `src/lib/server`           | Accounts, courses, assignments, grading                 |
| `src/components/workspace` | The analysis workspace                                  |
| `src/app`                  | Pages: `/explore`, `/instructor`, `/student`, sign-in   |
| `public/datasets`          | The dataset packages and their CSV exports              |
| `data-pipeline`            | Scripts that build the datasets from the original files |

More detail: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/SERVER_API.md](docs/SERVER_API.md).

Other commands:

```bash
npm run labs:build           # regenerate the lab library after editing a definition or a dataset
npm run data:csv -- cps2024  # rebuild a dataset's CSV export after rebuilding the dataset
npm run db:generate          # new database migration after changing src/lib/db/schema.ts
```

## Configuration

Everything is optional for local use. See `.env.example`.

| Variable                 | Purpose                                                                 |
| ------------------------ | ----------------------------------------------------------------------- |
| `DATABASE_URL`           | `libsql://…` for Turso. Default: `file:./.data/polilab.db`              |
| `DATABASE_AUTH_TOKEN`    | Turso token                                                             |
| `INSTRUCTOR_SIGNUP_CODE` | If set, creating an instructor account requires this code               |
| `DEMO_MODE`              | `1` shows the demo sign-in buttons. Never set it with real student data |

`TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` are read when the first two are not set. Those are the names the
Turso integration for Vercel adds to a project.

Database migrations in `drizzle/` are applied automatically the first time the database is opened.

### Hosting on Vercel

1. Import the repository as a Vercel project. `vercel.json` makes it build with `npm run build:hosted`.
2. Add a Turso database from the Vercel Marketplace and connect it to the project, or set `DATABASE_URL` and
   `DATABASE_AUTH_TOKEN` yourself. Choose the region nearest to the project's functions.
3. Deploy again. New settings reach only new deployments.

On a production deployment, `build:hosted` applies the database migrations before the build, so a broken
migration stops the deployment. With `DEMO_MODE=1` it also deletes and rebuilds the demo course, which keeps
its due dates current; other accounts are not touched. Demo mode also puts a notice on the sign-in pages and
asks search engines not to list the site.

Until a database is connected, the public pages work and the sign-in pages say that accounts are not set up
yet. The local SQLite file cannot be used on Vercel, because the disk there is read-only.

## Before real students use it

This prototype has not been through a security or accessibility review. In particular:

- **Set `INSTRUCTOR_SIGNUP_CODE`.** Without it anyone can create an instructor account, and instructors can
  read the answer keys of every lab in the library.
- **There is no email.** Accounts are not verified. A student who forgets a password gets a temporary one from
  the instructor's roster page; an instructor who forgets one has no way back in.
- **Sign-in attempts are limited per address using the `x-forwarded-for` header**, which is only trustworthy
  behind a proxy that sets it.
- **Student records are education records.** Hosting, retention and access need to meet your institution's
  rules (in the U.S., FERPA) before real names and grades go in.
- **No learning-management-system integration.** Grades leave through the CSV export.
- **Hiding the reading is a nudge, not a lock.** A new assignment hides the plain-English reading from
  students, and the instructor can show it in the assignment's settings. The Explore data page is public and
  still shows the reading for any analysis, so a student who goes looking can find it there.
- The readings and the tables round a few statistics differently, for example Cramér's V as .038 and 0.04.
  The labs accept either.
- The product name, the landing page's wording and its pricing section are placeholders. The name is set in
  `src/lib/config.ts`.

The project uses Next.js's earlier caching model: `cacheComponents` is off. The next major version of Next.js
makes it mandatory, so an upgrade will need that migration.

## Licence

No licence has been chosen for the code yet. The datasets are U.S. government works in the public domain; each
dataset's `meta.json` has its citation.
