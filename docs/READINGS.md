# How the readings are worded

Every result comes with a reading: a headline, a few paragraphs under "What this shows", and a "Keep in mind"
list. The text is produced by fixed rules in `src/lib/interpret`, not by an AI model, so the same result always
reads the same way. This page lists the rules an instructor is most likely to be asked about. They are
conventions, and the readings say so.

## Words for strength

| Word        | Correlation (r, absolute) | Cramér's V   | Eta-squared   |
| ----------- | ------------------------- | ------------ | ------------- |
| almost none | below .05                 | below .05    | below .0025   |
| very weak   | .05 to .09                | .05 to .09   | .0025 to .009 |
| weak        | .10 to .29                | .10 to .19   | .01 to .059   |
| moderate    | .30 to .49                | .20 to .39   | .06 to .139   |
| strong      | .50 to .69                | .40 to .59   | .14 to .29    |
| very strong | .70 or more               | .60 or more  | .30 or more   |

The cut-offs are in `strength.ts`. Labs 6 and 8 give students the same guide.

## Statistical significance

The cutoff is the usual .05 (`chance.ts`). A reading says what the p-value means in words ("would turn up by
chance about 1 time in 20"), calls the result statistically significant or not, and, when it is not, adds that
this is not proof of no relationship.

For the state-level dataset, which is a complete list of states and not a sample, the wording changes from
"if the population really had no relationship" to "if only chance were at work".

## Which groups are compared

A table can have many columns, so the headline picks one comparison (`compare.ts`):

1. With two groups, those two.
2. Democrats and Republicans, when the variable has them.
3. For an ordered variable, such as age groups or education, the lowest and highest categories, plus a
   sentence on whether the figures rise or fall steadily in between.
4. Otherwise, the widest gap.

Groups with fewer than 30 cases are passed over when at least two larger groups exist. If another pair of
groups differs far more than the one chosen, the reading mentions it.

## Controlled comparisons

When a control variable is added, the reading compares the gap in the whole table with the gap inside each
category of the control (`control.ts`). It needs at least two categories in which both groups have 30 or more
cases. The conclusion is one of:

| Conclusion  | When                                                                                         |
| ----------- | -------------------------------------------------------------------------------------------- |
| unclear     | fewer than two categories of the control have 30 or more cases in both groups                |
| differs     | the gap is clearly different from one category to another (an interaction)                   |
| emerges     | no clear gap overall, but a clear one within categories                                      |
| none        | no clear gap overall or within categories                                                    |
| holds       | the average gap within categories is 75% to 125% of the overall gap, or the change is within the margin of error |
| strengthens | it is more than 125% of the overall gap                                                      |
| weakens     | it is 25% to 75%                                                                             |
| disappears  | it is under 25% and cannot be told from zero                                                 |
| reverses    | it points the other way, and that cannot be put down to chance                               |

The rules are applied in this order. The average is weighted by the size of the groups in each category, and
"clearly different" is a test that the gaps are equal across categories.

## Regression

- Slopes are worded as "for each additional year of age … is … higher", holding the other predictors constant.
- For a categorical predictor, each category is compared with its reference category.
- Logistic regression is reported as odds ratios, and then as predicted probabilities, because odds are easy
  to misread. A numeric predictor moves from its lowest to its highest value; a category is compared with its
  reference category. The other predictors are held at their averages.
- R-squared is worded as the share of variation accounted for. McFadden's pseudo R-squared is described as not
  a percentage of variation explained.

## Cautions

Each caution appears only when it applies (`cautions.ts`):

- **Not proof of a cause.** On comparisons of groups, correlations and regressions. Where the dataset has a
  likely alternative explanation that is not in the analysis, such as education or age, the caution names it.
- **Statistically significant does not mean large.** When a result is statistically significant, the analysis
  has 1,000 or more cases, and the effect is "very weak" or smaller (in a crosstab, also when the gap is under
  5 percentage points).
- **Small groups.** Names any group with fewer than 30 cases.
- **Missing answers.** When 10% or more of the cases are left out because they have no answer.
- **Rows that are not people.** On the state-level dataset: the rows are states, not a random sample of
  people, so the significance test is a rough guide, and a pattern among states need not hold among
  individuals.
- **One unusual point.** In an unweighted correlation, when leaving out a single case would change r by .05 or
  more. On the state-level dataset the reading names the case.
- **Trouble with the calculation.** Very few cases, a chi-square table with many near-empty cells, an ordered
  set of categories treated as a number, or a logistic model with no sensible estimate.
- **Weights.** Whether the results describe the population (weights on) or the people interviewed (weights off).

## Hiding the reading in an assignment

Each assignment has a setting, "Show students the “What this shows” reading of each result". It is off for a new
assignment, so that interpreting a result is the student's work, and an instructor can turn it on for a first lab
or for practice.

With the setting off, a student working on the assignment sees the chart, the table, "Technical details" (the
test, its p-value, cases used and warnings about the calculation) and the R code. The headline, the paragraphs
under it and the "Keep in mind" list are left out, in the workspace and on the student's results page. The
instructor still sees the reading when grading.

Two limits to know about:

- The Explore data page is public and always shows the reading, so the setting is a nudge, not a lock.
- A percentage's margin of error is stated only in the reading. Lab 3 asks for one, so an assignment made from it
  starts with the reading shown. The editor warns when an assignment's text mentions "What this shows" while the
  reading is hidden.

## Changing the wording

The rules are plain TypeScript. After a change, run

```bash
npx vitest run src/lib/interpret -u
```

and read the diff of `src/lib/interpret/__golden__`: it holds the full reading for 27 analyses, so a wording
change shows up as text, not as a failing number.
