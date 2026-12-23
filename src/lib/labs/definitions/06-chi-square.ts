import { analysis, choice, numeric, right, rightIf, section, written, type LabDefinition } from "../authoring/compose";
import { above, gap, need } from "../authoring/reading";

export const chiSquare: LabDefinition = {
  id: "lab-06-chi-square",
  dataset: "cps2024",
  build({ only, crosstab }) {
    const sex = crosstab("voted", "sex");
    const women = sex.pct("Voted", "Female");
    const men = sex.pct("Voted", "Male");
    const sexGap = gap(women, men);
    need(sex.p < 0.001 && sex.v().exact < 0.05, "The national gender gap is no longer significant but tiny.");

    const educ = crosstab("voted", "educ");
    need(educ.p < 0.001, "Education and voting are no longer significantly related.");
    above(educ.v(), sex.v(), 0.2);

    const method = crosstab("vote_method", "region");
    need(method.p < 0.001, "Region and voting method are no longer significantly related.");
    above(method.v(), educ.v(), 0.05);
    need(method.v().exact > 0.4 && method.v().exact < 0.6, "Region and voting method are no longer strongly related.");

    const virginia = crosstab("voted", "sex", { filters: [only("state", "Virginia")] });
    const virginiaGap = gap(virginia.pct("Voted", "Female"), virginia.pct("Voted", "Male"));
    need(virginia.p > 0.08, "The gender gap in Virginia is too close to significance.");
    need(Math.abs(virginiaGap.exact - sexGap.exact) < 1, "The gap in Virginia is no longer similar to the national one.");
    const timesIn100 = Math.round(virginia.p * 100);

    return {
      title: "Chi-square: is it real, and is it large?",
      summary: "Test whether differences between groups could be due to chance, measure how strong they are, and see why these are two separate questions.",
      objectives: [
        "State a null hypothesis for a crosstab",
        "Say what a p-value means, and what it does not mean",
        "Use Cramér's V to judge the strength of a relationship",
        "Explain why sample size affects significance",
      ],
      topics: ["hypothesis tests", "chi-square", "p-values", "Cramér's V", "sample size"],
      estimatedMinutes: 50,
      description: "Any two groups in a sample will differ a little. This lab gives you tools for two questions: could chance alone produce this difference, and is the difference large enough to matter?",
      sections: [
        section(
          "test",
          "Could it be chance?",
          `A test starts from the **null hypothesis**: the idea that there is no relationship between the two variables in the population. The **chi-square test** compares your table with the table you would expect if that were true. It
          gives a **p-value**: the chance of getting differences at least as large as yours if the null hypothesis were true.

          A small p-value means that chance is a poor explanation. By convention, a result with a p-value below .05 is called **statistically significant**. PoliLab prints the test under the crosstab. With weights on, it uses a version of
          chi-square that allows for them (Rao–Scott), shown as F. The p-value is read in the same way.`,
          [
            choice({
              id: "null",
              points: 2,
              prompt: "You want to test whether men and women differ in turnout. What is the null hypothesis?",
              options: [
                "Women vote more than men",
                right("In the population, men and women are equally likely to vote"),
                "In the sample, men and women voted at exactly the same rate",
                "Half of men and half of women vote",
              ],
              explanation: `The null hypothesis says that there is no relationship in the **population**. You do not need a test for the sample, because you can see its percentages. And equal rates do not have to be 50%: any rate will do, if it is the same for both.`,
            }),
            analysis({
              id: "sex-run",
              points: 2,
              prompt: "Make a crosstab with [[voted]] as the outcome (rows) and [[sex]] as the groups to compare (columns). Leave weights on in this lab. Attach the result.",
              spec: sex.spec,
              explanation: "<<voted>> goes in Outcome, and <<sex>> goes in Groups to compare. The test is in the note under the table.",
            }),
            numeric({
              id: "sex-gap",
              points: 1,
              prompt: "In your table of [[voted]] by [[sex]], how many percentage points higher was turnout among women than among men?",
              unit: "percentage points",
              reading: sexGap,
              explanation: `${women} of women and ${men} of men voted: a gap of ${sexGap} percentage points.`,
            }),
            choice({
              id: "sex-p",
              points: 3,
              prompt: "The note under the table says p < .001. What does this mean?",
              options: [
                "There is less than a 1 in 1,000 chance that the null hypothesis is true",
                "Women's turnout is more than 99.9% higher than men's",
                "The relationship between sex and voting is very strong",
                right("If men and women in the population were equally likely to vote, a gap this large would turn up by chance less than 1 time in 1,000"),
              ],
              explanation: `The p-value **assumes** that the null hypothesis is true, and says how surprising your data would be in that case. So it cannot be the probability that the null hypothesis is true, although this is the most common misreading. It also says nothing about how
              large or strong the difference is. That is the next section.`,
            }),
          ],
        ),
        section(
          "strength",
          "Is it large?",
          `**Cramér's V** measures the strength of a relationship in a crosstab. It runs from 0 (no relationship) to 1 (a perfect one). It has no direction, so it is never negative. A rough guide: below .10 is very weak, .10 to .19 is weak,
          .20 to .39 is moderate, and .40 or more is strong. PoliLab prints V after the p-value.

          V can be compared from table to table, even when the tables have different numbers of categories. Use it together with the percentages, which tell you what the relationship looks like.`,
          [
            numeric({
              id: "sex-v",
              points: 1,
              prompt: "What is Cramér's V in your table of [[voted]] by [[sex]], as printed under the table?",
              reading: sex.v(),
              explanation: `The note shows V = ${sex.v()}, which is close to zero: almost no relationship.`,
            }),
            numeric({
              id: "educ-v",
              points: 2,
              prompt: "Change the groups to compare to [[educ]], and keep [[voted]] as the outcome (rows). What is Cramér's V now?",
              reading: educ.v(),
              explanation: `V is ${educ.v()}, a moderate relationship. Turnout runs from ${educ.pct("Voted", "Less than high school")} among people without a high school diploma to ${educ.pct("Voted", "Advanced degree")} among those with an advanced degree.`,
            }),
            choice({
              id: "strength-compare",
              points: 3,
              prompt: "The p-value is below .001 in both tables. What should you conclude about sex, education and voting?",
              options: [
                right("Both relationships are unlikely to be due to chance, but education is far more closely related to voting than sex is"),
                "Both relationships are equally strong, because they have the same p-value",
                "Neither relationship matters, because both values of V are below 1",
                "Sex is more closely related to voting, because it has only two categories",
              ],
              explanation: `Two results can be equally significant and have very different strengths. V is ${educ.v()} for education and only ${sex.v()} for sex. With tens of thousands of cases, even a very weak relationship gets a tiny p-value.`,
            }),
            numeric({
              id: "method-v",
              points: 2,
              prompt: "Now make a crosstab with [[vote_method]] as the outcome (rows) and [[region]] as the groups to compare (columns). What is Cramér's V?",
              reading: method.v(),
              explanation: `V is ${method.v()}, a strong relationship and the strongest of the three. ${method.pct("By mail", "West")} of voters in the West voted by mail, compared with ${method.pct("By mail", "South")} in the South.`,
            }),
          ],
        ),
        section(
          "size",
          "The part played by sample size",
          `The more people you interview, the smaller the differences you can tell apart from chance. So the same gap can be significant in a large sample and not in a small one. The gap has not changed, only how sure you can be about it.

          To see this, repeat the first table for a single state.`,
          [
            analysis({
              id: "state-run",
              points: 2,
              prompt: "Make the crosstab of [[voted]] (outcome) by [[sex]] (groups to compare) again. Under **Who is included**, add a filter that keeps only **Virginia** on [[state]]. Attach the result.",
              spec: virginia.spec,
              require: { requireFilters: true },
              explanation: "Choose Add a filter, pick <<state>>, and tick only Virginia. The outcome and the groups stay the same.",
            }),
            numeric({
              id: "state-p",
              points: 2,
              prompt: "With the filter for Virginia on [[state]], what is the p-value for [[voted]] by [[sex]], as printed under the table?",
              reading: virginia.pShown(),
              explanation: `The p-value is ${virginia.pShown()}. If there were no gender gap among Virginia's adult citizens, a gap at least this large would turn up by chance about ${timesIn100} times in 100.`,
            }),
            choice({
              id: "state-meaning",
              points: 3,
              prompt: `The gap between women and men is ${virginiaGap} percentage points in Virginia and ${sexGap} in the whole country. Why is only the national gap statistically significant?`,
              options: [
                "The gap in Virginia is smaller",
                "Women and men in Virginia vote at the same rate",
                rightIf(virginiaGap.exact > sexGap.exact - 0.5, `The Virginia table has only ${virginia.n()} people, so a gap of this size could easily be due to chance`),
                "The Virginia sample is not weighted",
              ],
              explanation: `The gaps are about the same size. What differs is the number of people: ${virginia.n()} in Virginia and ${sex.n()} in the country. Be careful with "not significant". It does not show that women and men in Virginia vote at the same rate. It
              means that this sample is too small to say.`,
            }),
            written({
              id: "significant-write",
              points: 4,
              prompt: "A headline says: \"Significant gender gap in turnout, survey of 72,590 people finds.\" In three or four sentences, explain what \"significant\" means here, and tell readers how large the gap really is. Use the percentages and Cramér's V.",
              rubric: `1 point for explaining that significant means unlikely to be due to chance. 1 point for the correct percentages or gap. 1 point for using V to say that the relationship is very weak. 1 point for linking the two: a very large sample makes even a small gap significant. An answer that treats "significant" as "large" or "important" gets at most 2 points.`,
              sampleAnswer: `Here, "significant" means that a gap this size would be very unlikely if women and men in the population voted at the same rate (p < .001). It does not mean that the gap is large. ${women} of women voted, compared with ${men} of men, a difference of only ${sexGap} percentage points, and Cramér's V is ${sex.v()}, close to zero. With a sample this big, even very small differences pass the test.`,
            }),
          ],
        ),
      ],
    };
  },
};
