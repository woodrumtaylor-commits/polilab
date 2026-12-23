# The lab library: a guide for instructors

PoliLab comes with ten labs that follow the usual order of an undergraduate course in political-science research methods. Add any of them to a course and edit it freely: your copy is separate from the library.

Each lab teaches one main idea. Its sections open with a short reading, then ask students to run an analysis, read a number from it, and say what the number means. Most questions are graded automatically. Each lab ends with one short written answer, graded by hand, with a rubric and a sample answer.

## The sequence

| # | Lab | Dataset | Questions | Points (by hand) | Minutes |
|---:|---|---|---:|---:|---:|
| 1 | Getting started: variables, codebooks and a first table | cps2024 | 12 | 27 (4) | 40 |
| 2 | Describing one variable: center and spread | cps2024 | 13 | 26 (4) | 45 |
| 3 | Samples, weights and margins of error | cps2024 | 12 | 26 (4) | 50 |
| 4 | Crosstabs: who votes? | cps2024 | 12 | 26 (4) | 50 |
| 5 | Controlled comparisons | cps2024 | 12 | 28 (4) | 55 |
| 6 | Chi-square: is it real, and is it large? | cps2024 | 12 | 27 (4) | 50 |
| 7 | Comparing means | cps2024 | 12 | 28 (4) | 50 |
| 8 | Correlation and the best-fitting line | states2024 | 12 | 28 (4) | 55 |
| 9 | Multiple regression | states2024 | 11 | 27 (4) | 55 |
| 10 | Logistic regression: modeling who votes | cps2024 | 13 | 29 (4) | 55 |

The minutes are estimates for a student who has done the reading. They have not been timed with a class.

`cps2024` is the Census Bureau's Current Population Survey for November 2024: 72,590 adult citizens. `states2024` has the 50 states and the District of Columbia.

## What each lab teaches

**1. Getting started.** Cases, variables and values; the codebook; missing answers; nominal, ordinal and interval variables; a first frequency table and its base.
Assumes: nothing. Variables: `vote_answer`, `vote_method`, `own_home`, `region`, `residence`, `age`.
Graded by hand: a description of how Americans cast their ballots.

**2. Describing one variable.** Mode, median and mean; cumulative percentages; skew; standard deviation and interquartile range; filters.
Assumes: levels of measurement (lab 1). Variables: `educ`, `marital`, `household_size`, `income_k`, `age`, `hours`, `work_class`.
Graded by hand: a description of the ages of adult citizens.

**3. Samples, weights and margins of error.** What weights correct; confidence intervals; sample size; two ways of measuring turnout, and how they compare with official counts.
Assumes: frequency tables and filters (labs 1 and 2). Variables: `race`, `voted_census`, `voted`, `state`.
Graded by hand: a response to a news report that uses the higher turnout rate.

**4. Crosstabs.** Dependent and independent variables; column and row percentages; describing a pattern.
Assumes: percentages and their base (lab 1). Variables: `voted`, `age4`, `educ`, `vote_method`, `region`, `residence`.
Graded by hand: turnout and the time people have lived at their address.

**5. Controlled comparisons.** Holding a third variable constant; spurious, additive and interaction patterns.
Assumes: lab 4. Variables: `voted`, `metro`, `college`, `own_home`, `residence`, `age4`.
Graded by hand: how the link between a degree and voting depends on age.

**6. Chi-square.** The null hypothesis; p-values; Cramér's V; why a significant result can be a small one, and why a small sample can miss a real difference.
Assumes: lab 4. Variables: `voted`, `sex`, `educ`, `vote_method`, `region`, `state`.
Graded by hand: what "significant" means in a headline.

**7. Comparing means.** Means by group; the difference and its confidence interval; t-tests and F-tests; averages and individuals.
Assumes: means and standard deviations (lab 2), confidence intervals (lab 3), p-values (lab 6). Variables: `age`, `hours`, `income_k`, `voted`, `college`, `own_home`, `vote_method`.
Graded by hand: are nonvoters too busy with work?

**8. Correlation.** Scatterplots and r; slope, intercept and r-squared; an outlier; the ecological fallacy.
Assumes: levels of measurement (lab 1), filters (lab 2). Variables: `trump_pct`, `college_pct`, `foreign_born`, `turnout`.
Graded by hand: what a pattern among states can and cannot show.

**9. Multiple regression.** Controlling for other variables; how a coefficient changes; prediction; R-squared and adjusted R-squared.
Assumes: labs 5, 6 and 8. Variables: `trump_pct`, `med_income`, `college_pct`, `white_pct`.
Graded by hand: did rich states vote against Trump because of their money?

**10. Logistic regression.** Odds and odds ratios; predicted chances; percent correctly predicted; controls.
Assumes: labs 5 and 9. Variables: `voted`, `college`, `age`, `own_home`, `metro`.
Graded by hand: explaining a model to an election official.

## Good to know when teaching with these labs

- **Weights.** Students leave weights on, except where lab 3 asks them to switch them off. The state data have none.
- **Margins of error.** PoliLab treats the survey as a simple weighted sample, so its margins of error, and its p-values, are somewhat too small. For the national turnout rate, the Census Bureau's standard error is about one and a half times PoliLab's. Lab 3 tells students this.
- **Two turnout rates.** Labs 4 to 7 and 10 use `voted`, which leaves out people who gave no answer, so turnout looks higher than the published rate. Lab 3 explains why. If you skip it, mention this in class.
- **Tests on states.** The states are not a random sample. Labs 8 and 9 treat significance tests as a rough guide.
- **Causes.** The labs describe relationships and do not claim causes. Several wrong options and rubric notes are about this.
- **Partial credit.** A crosstab with rows and columns swapped earns half credit. A percentage entered as a proportion earns no credit, but the student is told what to check.
- **Rounding.** An answer earns credit if it matches the screen, rounded as the question asks. When a question asks for a difference between two percentages, both the exact difference and the difference between the rounded figures are accepted.
- **Readings.** An assignment made from a lab starts with the plain-English reading hidden, so students interpret each result themselves. Every number the labs ask for is in a table. The exception is lab 3: its margin-of-error questions read the figure from "What this shows", so it starts with the reading shown. You can change this in each assignment's settings.
- **Reusing a lab.** The answers are the same for every class and every term.

## For developers: answer keys

No key is typed by hand. Each lab in `src/lib/labs/definitions` runs its analyses on the real datasets with PoliLab's own statistics code. Numeric keys, the figures in explanations and the sample answers all come from the results. The outcome is written to `src/lib/labs/library.generated.ts`, which is committed, so the app never loads a dataset to serve a lab.

After changing a dataset or a definition, run this from the project folder:

```
npx tsx scripts/build-labs.ts
```

Add `--print` to see every lab with its key, for proofreading. Review the differences in the generated file before you commit it. Assignments that were already copied into courses keep their old keys.

**Labs and the reading.** A definition that sends students to "What this shows" sets `showReadings: true`, and assignments made from it start with the reading shown. The tests hold every other lab to figures that are in a table, and fail if a lab's text mentions "What this shows" without the setting, or sets it without needing it.

**When the build fails.** Definitions state what must be true for a question to have one clear answer, such as "turnout rises by at least 2 points with each age group". If new data break such a condition, the build stops and names the lab and the condition. Rewrite the question; do not just loosen the condition.

**What is checked by hand.** Most choice questions about concepts have a fixed correct option. The conditions in the definition protect the ones that depend on data. Two figures come from outside the datasets, and are constants at the top of `03-samples-and-weights.ts`: the 236.1 million adult citizens, and the standard error of 0.3 points for national turnout. Both are from the Census Bureau's tables and documentation for the November 2024 supplement. The official vote total in that lab is the sum of `total_votes` in `states2024`.

**Tests.** `npx vitest run src/lib/labs` rebuilds every key and fails if the generated file is out of date. It also checks that each figure a student must read appears in the results panel, that a student who follows the prompts earns full automatic credit, and that common mistakes get the intended feedback.

**Rules for new questions**

- Write variables as `[[age4]]` (label and name) or `<<age4>>` (name only). The build fills them in and rejects unknown names.
- Name every variable, filter and weights setting that a numeric or analysis question depends on. The build checks this.
- Do not rename the ids of labs or questions. A test keeps the list.
- Do not ask for a number that rests on fewer than 200 people in a group, or for a p-value shown as "< .001".
