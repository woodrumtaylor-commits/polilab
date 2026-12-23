import { analysis, choice, numeric, right, section, written, type LabDefinition } from "../authoring/compose";
import { above, need } from "../authoring/reading";

export const comparingMeans: LabDefinition = {
  id: "lab-07-comparing-means",
  dataset: "cps2024",
  build({ only, means }) {
    const age = means("age", "voted");
    above(age.mean("Voted"), age.mean("Did not vote"), 5);
    need(age.ciLow().exact > 2, "The age difference is no longer clearly above zero.");

    const hours = means("hours", "voted");
    need(hours.p < 0.03 && hours.diff().exact > 0 && hours.diff().exact < 1, "Working hours no longer show a significant but tiny difference.");
    const minutes = Math.round(hours.diff().exact * 60);
    const hoursNoDegree = means("hours", "voted", { filters: [only("college", "No")] });
    need(hoursNoDegree.p > 0.2 && hoursNoDegree.ciLow().exact < -0.1 && hoursNoDegree.ciHigh().exact > 0.1, "The filtered difference is too close to significance.");

    const income = means("income_k", "own_home");
    const [owners, renters] = [income.mean("Owned"), income.mean("Rented or rent-free")];
    above(owners, renters, 20);
    need(income.sd("Rented or rent-free").exact > income.diff().exact, "Incomes of owners and renters no longer overlap widely.");

    const method = means("age", "vote_method");
    const [electionDay, early, mail] = ["In person on Election Day", "In person before Election Day", "By mail"].map(method.mean);
    above(early, electionDay, 2);
    above(mail, electionDay, 2);
    need(method.p < 0.001, "Age no longer differs by voting method.");

    return {
      title: "Comparing means",
      summary: "Compare average ages, working hours and incomes between groups, and use confidence intervals and t-tests to judge the differences.",
      objectives: [
        "Know when to compare means and when to compare percentages",
        "Read a difference in means and its 95% confidence interval",
        "Use a t-test to decide whether a difference could be due to chance",
        "Tell a difference in averages from a statement about individuals",
      ],
      topics: ["comparing means", "t-tests", "confidence intervals", "practical significance"],
      estimatedMinutes: 50,
      description: "When the outcome is a number, such as age or income, you can compare its average between groups. You will test some common ideas about voters, including that nonvoters are too busy working.",
      sections: [
        section(
          "difference",
          "A difference in means",
          `Crosstabs suit outcomes made up of categories. When the outcome is a number, compare its **mean** in each group instead. In the **Compare means** tab, the outcome to average must be a number, and the groups come from a variable with categories.

          Under the table, PoliLab gives the **difference** between the two means and its 95% confidence interval: a range of plausible values for the difference in the population. If that range does not include 0, chance alone is not a good
          explanation for the difference. Leave weights on in this lab.`,
          [
            choice({
              id: "when-means",
              points: 2,
              prompt: "For which question should you compare **means** rather than percentages in a crosstab?",
              options: [
                "Are renters less likely to vote than homeowners?",
                right("Do people who voted work more hours per week than people who did not?"),
                "Does the way people vote differ between regions?",
                "Are veterans more likely to be registered to vote?",
              ],
              explanation: `Hours per week is a number, so you can average it for each group. In the other three questions the outcome is a category (voted or not, way of voting, registered or not), so you would compare percentages.`,
            }),
            analysis({
              id: "age-run",
              points: 3,
              prompt: "In the **Compare means** tab, compare the average [[age]] (the outcome) of people who voted and people who did not, using [[voted]] as the groups to compare. Attach the result.",
              spec: age.spec,
              explanation: "<<age>> is the number to average, so it goes in Outcome to average. <<voted>> defines the two groups.",
            }),
            numeric({
              id: "age-diff",
              points: 2,
              prompt: "In your comparison of [[age]] by [[voted]], how many years older were voters than nonvoters on average? Read the difference in the note under the table.",
              unit: "years",
              reading: age.diff(),
              explanation: `Voters averaged ${age.mean("Voted")} years and nonvoters ${age.mean("Did not vote")}, a difference of ${age.diff()} years.`,
            }),
            choice({
              id: "age-ci",
              points: 2,
              prompt: `The 95% confidence interval for this difference runs from ${age.ciLow()} to ${age.ciHigh()} years. What does it tell you?`,
              options: [
                `95% of voters are between ${age.ciLow()} and ${age.ciHigh()} years older than nonvoters`,
                "Every voter is older than every nonvoter",
                right(`In the population, voters are plausibly about ${age.diff().exact.toFixed(0)} years older on average, and no difference at all is not plausible`),
                "The difference could be zero, because every estimate has some error",
              ],
              explanation: `The interval is about the difference between the two **averages**, not about pairs of people. All of it is well above 0, so "no difference" does not fit the data. The t-test agrees: p < .001.`,
            }),
          ],
        ),
        section(
          "too-busy",
          "Significant, but how large?",
          `Some nonvoters say they were too busy. Do nonvoters work longer hours? The variable [[hours]] covers employed people only.

          A **t-test** gives the p-value for a difference between two means: the chance of a difference at least this large if the two groups had the same mean in the population. As in a crosstab, a small p-value does not mean a large difference. Look
          at the size in real units, and ask whether it would matter to anyone.`,
          [
            numeric({
              id: "hours-diff",
              points: 2,
              prompt: "Compare the average [[hours]] (the outcome) of people who voted and people who did not, using [[voted]] as the groups. How many more hours per week did voters work on average?",
              unit: "hours",
              reading: hours.diff(),
              explanation: `Voters averaged ${hours.mean("Voted")} hours and nonvoters ${hours.mean("Did not vote")}. The difference is ${hours.diff()} hours, or about ${minutes} minutes a week.`,
            }),
            choice({
              id: "hours-meaning",
              points: 3,
              prompt: `The t-test gives p = ${hours.pShown()}. What is the best conclusion about working hours and voting among employed people?`,
              options: [
                "Nonvoters work much longer hours, which is why they do not vote",
                "The difference is due to chance, because it is so small",
                "Voters work much longer hours, because the difference is statistically significant",
                right("Voters work slightly longer hours, but the difference is too small to matter in practice"),
              ],
              explanation: `The p-value is below .05, so chance is not a good explanation. But the difference is about ${minutes} minutes a week. With ${hours.n()} people in the comparison, even a difference this small is significant. If anything, nonvoters work
              slightly **less**, so long working hours do not explain why they stay home. That does not mean that no one was too busy: this compares averages.`,
            }),
            numeric({
              id: "hours-filter",
              points: 2,
              prompt: "Now add a filter that keeps only people **without** a bachelor's degree (**No** on [[college]]) and compare [[hours]] by [[voted]] again. What is the **upper** end of the 95% confidence interval for the difference?",
              unit: "hours",
              reading: hoursNoDegree.ciHigh(),
              explanation: `The difference is now ${hoursNoDegree.diff()}, and its interval runs from ${hoursNoDegree.ciLow()} to ${hoursNoDegree.ciHigh()}.`,
            }),
            choice({
              id: "hours-filter-meaning",
              points: 2,
              prompt: "What does that interval say about voters and nonvoters without a bachelor's degree?",
              options: [
                right("It includes 0, so there is no clear evidence that their average hours differ"),
                "It includes 0, so it proves that their average hours are exactly the same",
                "It does not include 0, so voters clearly work longer hours",
                "It includes negative numbers, so there must be an error in the data",
              ],
              explanation: `The interval goes from below 0 to above 0. Voters could work slightly less or slightly more, so we cannot say which. That is a lack of evidence for a difference, not proof that there is none. But the interval is narrow, so a large difference can
              be ruled out. The numbers can be negative because this is a difference between two means.`,
            }),
          ],
        ),
        section(
          "overlap",
          "Averages and individuals",
          `A difference in means says nothing about any single person. Groups with different averages usually overlap a lot. The standard deviation of each group, in the table, shows how much people inside the group differ. Compare it with the difference between the means.

          You can also compare more than two groups. PoliLab then uses an **F-test**. Its null hypothesis is that all the groups have the same mean. A small p-value says that at least one differs, but not which one, so go back to the means to find out.`,
          [
            numeric({
              id: "income-diff",
              points: 2,
              prompt: "Remove the filter. Compare the average [[income_k]] (the outcome) by [[own_home]] (the groups). How much higher is the average family income of people in owned homes? Answer in thousands of dollars, as in the table.",
              unit: "thousand dollars",
              reading: income.diff(),
              explanation: `The averages are ${owners} and ${renters}, so the difference is ${income.diff()}, or about $${Math.round(income.diff().exact)},000. The true difference is probably larger, because incomes are capped at $150,000 in this variable.`,
            }),
            choice({
              id: "income-overlap",
              points: 2,
              prompt: `The standard deviation of income is ${income.sd("Owned")} among people in owned homes and ${income.sd("Rented or rent-free")} among people in rented homes. Which statement is supported?`,
              options: [
                "Everyone in an owned home has a higher family income than everyone in a rented home",
                "The two groups have the same average income, because their standard deviations are similar",
                right("On average people in owned homes have higher incomes, but many people in rented homes have higher incomes than many in owned homes"),
                "The difference between the averages is due to chance, because it is smaller than the standard deviations",
              ],
              explanation: `The spread inside each group is larger than the difference between them, so the groups overlap widely. That says nothing about chance: the averages of groups this large are known precisely, and the difference is far from 0 (p < .001).`,
            }),
            choice({
              id: "method-age",
              points: 2,
              prompt: "Compare the average [[age]] (the outcome) by [[vote_method]] (the groups). Which statement is supported?",
              options: [
                "Voters who voted by mail were the youngest on average",
                right("Voters who voted in person on Election Day were the youngest on average"),
                "The three groups had the same average age, because the F-test covers all of them at once",
                "The F-test shows that mail voters differ from early in-person voters",
              ],
              explanation: `Election Day voters averaged ${electionDay} years, against ${early} for those who voted early in person and ${mail} for those who voted by mail. The F-test (p < .001) shows only that the three averages are not all the same. To see who
              differs, you have to read the means.`,
            }),
            written({
              id: "means-write",
              points: 4,
              prompt: "Someone says: \"People who don't vote are just too busy with work.\" In three or four sentences, respond using your comparison of working hours. Give the means or the difference, comment on both its significance and its size, and mention one thing this comparison cannot tell us.",
              rubric: `1 point for the correct means or difference. 1 point for significance, correctly explained. 1 point for saying that the difference is tiny in practice, or that it goes in the opposite direction to the claim. 1 point for a real limit: it covers only employed people, usual hours are not the hours on Election Day, other demands such as child care are not measured, or averages hide individuals.`,
              sampleAnswer: `Among employed people, nonvoters worked ${hours.mean("Did not vote")} hours a week on average and voters ${hours.mean("Voted")}. The difference of ${hours.diff()} hours is statistically significant (p = ${hours.pShown()}), but it is only about ${minutes} minutes a week, and it is voters who work more. So longer working hours do not explain why people do not vote. The comparison leaves out people without a job, and it does not measure other demands on time, such as caring for children or having no control over one's schedule.`,
            }),
          ],
        ),
      ],
    };
  },
};
