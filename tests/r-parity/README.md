# R parity checks

`parity.test.ts` compares the statistics engine (`src/lib/stats`) with numbers computed by R for the analyses in
`cases.ts`, each weighted and unweighted, on the synthetic survey in `tests/fixtures/mini`. The R numbers come from
running **the R script PoliLab shows to students** (`src/lib/rcode`), so the tests cover the engine and the generated
code together. The suite itself does not need R: it reads the stored values in `reference/`.

    npx vitest run tests/r-parity

## Regenerating the reference values

Needed after changing `cases.ts`, the fixture, or anything in `src/lib/rcode` (a test fails when a stored script is out
of date). Requires R with the `survey` and `jsonlite` packages (Debian/Ubuntu: `apt-get install r-base r-cran-survey
r-cran-jsonlite`).

    npx tsx tests/r-parity/generate-references.ts

It prints, for each kind of analysis, how many values were compared and the largest relative difference, and lists any
mismatch. Add `--keep` to keep the scripts and the output R printed. Check that no mismatches are listed before committing: the
command writes what R says, not what the engine says.

## Random stress test

    npx tsx tests/r-parity/fuzz.ts 500 1      # number of analyses per dataset, random seed

Draws random analyses and filters on the fixture and on a deliberately awkward dataset (zero and missing weights, rare
categories, tiny subsets) and compares each with R. Not part of the test suite.

## Tolerances

Estimates, standard errors and statistics: 1e-6 relative (1e-8 absolute near zero). p-values: 1e-6 absolute, and 1%
relative below 1e-6.

## Files

- `cases.ts`: the analyses. `compare.ts`: the comparison and its tolerances.
- `extract.R`: runs each script and reads the numbers from the R objects it creates.
- `distributions.R`: reference values for the t, F, chi-square and normal distribution functions.
- `reference/analyses.json`, `reference/distributions.json`: stored R output, with the scripts that produced it.

## Where the engine deliberately differs from R

- A group with a single case has no standard deviation or standard error (`NaN`); `svymean` reports a standard error of 0.
- Percentages' confidence intervals are cut off at 0 and 100 (the R scripts do the same with `pmin`/`pmax`).
- No test is reported when the outcome does not vary within any group. R stops, or returns a huge or undefined F.
- When empty cells make the Rao-Scott correction undefined, `svychisq` stops with a "singular" error; the engine
  returns no test and a warning.
- Under (quasi-)complete separation a logit has no finite estimates. The engine warns; its numbers may differ from R's,
  and neither is meaningful.
- With only one residual degree of freedom (three cases), `confint()` on a weighted model returns an infinite interval
  because of rounding inside the survey package. The engine returns the ordinary t interval.
