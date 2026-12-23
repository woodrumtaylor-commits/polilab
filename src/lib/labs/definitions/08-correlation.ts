import { analysis, choice, numeric, right, rightIf, section, written, type LabDefinition } from "../authoring/compose";
import { derived, need } from "../authoring/reading";

/** Keeps every state and drops the District of Columbia. */
const MAX_COLLEGE = 60;

export const correlation: LabDefinition = {
  id: "lab-08-correlation",
  dataset: "states2024",
  build({ correlation: correlate, rankedRows }, load) {
    const trump = correlate("college_pct", "trump_pct");
    const [r, r2, slope, intercept] = [trump.r(), trump.r2(), trump.slope(), trump.intercept()];
    need(r.exact < -0.7 && trump.p < 0.001, "The main correlation is no longer very strong.");
    const [size, share] = [Math.abs(r.exact).toFixed(2), Math.round(r2.exact * 100)];
    const at30 = derived([intercept, slope], (a, b) => a + b * 30, 0, "%");

    const byCollege = rankedRows("college_pct");
    const byTrump = rankedRows("trump_pct");
    const outlier = byCollege[byCollege.length - 1];
    need(outlier.label === "District of Columbia" && byTrump[0].label === "District of Columbia", "The District of Columbia is no longer the outlier.");
    need(outlier.value > MAX_COLLEGE && byCollege[byCollege.length - 2].value < MAX_COLLEGE - 5, "The filter no longer removes the District of Columbia alone.");

    const states = correlate("college_pct", "trump_pct", { filters: [{ variable: "college_pct", max: MAX_COLLEGE }] });
    need(Math.abs(states.r().exact) < Math.abs(r.exact) - 0.04 && states.r().exact < -0.7, "Leaving out DC no longer weakens the correlation a little.");

    const foreign = correlate("foreign_born", "turnout");
    need(foreign.p > 0.5 && Math.abs(foreign.r().exact) < 0.1, "Foreign-born share and turnout are now related across states.");
    const people = load("cps2024").crosstab("voted", "naturalized");
    const [birth, naturalized] = [people.pct("Voted", "Citizen from birth"), people.pct("Voted", "Naturalized citizen")];
    need(birth.exact - naturalized.exact > 5, "Naturalized citizens no longer vote less.");

    return {
      title: "Correlation and the best-fitting line",
      summary: "Use the 50 states and DC to see how education and the 2024 presidential vote go together, and learn why states are not people.",
      objectives: [
        "Read the direction and strength of a relationship from a scatterplot and r",
        "Interpret the slope, the intercept and r-squared of a line",
        "Find an outlier and check how much it matters",
        "Explain the ecological fallacy",
      ],
      topics: ["scatterplots", "correlation", "bivariate regression", "outliers", "ecological fallacy"],
      estimatedMinutes: 55,
      description: "This lab uses a new dataset with one row for each state and one for the District of Columbia. It covers the 2024 presidential vote, turnout, and facts about each state's residents.",
      sections: [
        section(
          "scatter",
          "Scatterplots and r",
          `When both variables are numbers, a **scatterplot** shows every case as a point: the independent variable runs across, and the dependent variable runs up. If the points rise from left to right, the relationship is **positive**. If they fall, it is **negative**.

          The **correlation coefficient**, **r**, sums this up in one number from −1 to 1. The sign gives the direction. The distance from 0 gives the strength, or how closely the points follow a straight line. A rough guide: .10 to .29 is
          weak, .30 to .49 is moderate, .50 to .69 is strong, and .70 or more is very strong. This dataset has no survey weights.`,
          [
            analysis({
              id: "trump-run",
              points: 3,
              prompt: "In the **Correlation** tab, choose [[trump_pct]] as the outcome (Y) and [[college_pct]] as the explanation (X). Attach the result.",
              spec: trump.spec,
              explanation: "The vote is what we want to explain, so <<trump_pct>> goes in Outcome and runs up the chart. <<college_pct>> goes in Explanation.",
            }),
            numeric({
              id: "trump-r",
              points: 2,
              prompt: "What is **r** for [[trump_pct]] and [[college_pct]]? Include the minus sign if there is one.",
              reading: r,
              explanation: `r is ${r}. The sign matters: without it, you would be saying that Trump did better in states with more college graduates.`,
            }),
            choice({
              id: "trump-meaning",
              points: 2,
              prompt: "What does this value of r tell you?",
              options: [
                "The relationship is weak, because r is below 0",
                `Trump's share falls by ${size} points for each additional point of college graduates`,
                rightIf(r.exact < -0.7, "States with a larger share of college graduates tended to give Trump a smaller share of the vote, and the pattern is very strong"),
                `About ${size.slice(2)}% of college graduates did not vote for Trump`,
              ],
              explanation: `The minus sign gives the direction: as one goes up, the other goes down. The size, close to 1, gives the strength. A negative r is not a weak one: −${size} is just as strong as ${size}. And r is not a slope or a percentage of people.`,
            }),
          ],
        ),
        section(
          "line",
          "The best-fitting line",
          `The line through the points is the **regression line**: the straight line that comes closest to them. It has two parts. The **slope** is the change in the outcome for each one-unit increase in the explanation. The **intercept** is the value of the line
          where the explanation is 0. Together they make a prediction: intercept + slope × value.

          **r-squared** is the share of the variation in the outcome that the line accounts for, from 0 to 1.`,
          [
            numeric({
              id: "trump-slope",
              points: 2,
              prompt: "Stay with [[trump_pct]] (outcome) and [[college_pct]] (explanation). What is the **slope** of the line?",
              unit: "percentage points",
              reading: slope,
              explanation: `The slope is ${slope}. For each additional percentage point of adults with a bachelor's degree, a state's Trump share was about ${slope.text.replace("\u2212", "")} percentage points lower on average.`,
            }),
            numeric({
              id: "trump-predict",
              points: 3,
              prompt: "Use the intercept and the slope for [[trump_pct]] and [[college_pct]] to predict Trump's percentage in a state where **30%** of adults have a bachelor's degree.",
              hint: "Prediction = intercept + slope × 30. The slope is negative.",
              unit: "%",
              reading: at30,
              explanation: `${intercept} + (${slope} × 30) comes to about ${at30}. This is the average for states like that, not a promise about any one of them: real states lie above and below the line.`,
            }),
            choice({
              id: "trump-intercept",
              points: 2,
              prompt: `The intercept is ${intercept}. How should you understand it?`,
              options: [
                `Trump received ${intercept}% of the vote in an average state`,
                right(`It is where the line would be for a state with no college graduates, and since no state is close to that, it has no real meaning by itself`),
                "It shows a mistake in the data, because no percentage can be above 100",
                "It is the highest percentage Trump received in any state",
              ],
              explanation: `The intercept is the prediction when <<college_pct>> is 0. The lowest value in the data is ${byCollege[0].value.toFixed(1)}% (${byCollege[0].label}), so the line is stretched far beyond any real state, and it gives an impossible result. The
              intercept is still needed for making predictions within the range of the data.`,
            }),
            choice({
              id: "trump-r2",
              points: 2,
              prompt: `r-squared is ${r2}. What does that mean?`,
              options: [
                right(`Differences in education between states account for about ${share}% of the variation in Trump's share of the vote`),
                `The line predicts the right result in about ${share}% of states`,
                `About ${share}% of the vote was caused by education`,
                `About ${share}% of voters have a bachelor's degree`,
              ],
              explanation: `r-squared is ${r} multiplied by itself. It is about variation between states, in the statistical sense of "accounts for". It is not a share of states that are predicted correctly, and it does not show a cause.`,
            }),
          ],
        ),
        section(
          "outlier",
          "One unusual point",
          `An **outlier** is a case far from the others. With only 51 cases, a single one can change the results. The honest approach is to find it, ask why it is unusual, run the analysis with and without it, and report what changes. Do not drop a case only because it does not fit.`,
          [
            choice({
              id: "outlier-find",
              points: 1,
              prompt: "On your scatterplot of [[trump_pct]] and [[college_pct]], hover over the point at the far lower right, away from all the others. Which place is it?",
              options: ["Vermont", "Massachusetts", "West Virginia", rightIf(outlier.label === "District of Columbia", "District of Columbia")],
              explanation: `It is the District of Columbia, where ${outlier.value.toFixed(1)}% of adults have a bachelor's degree and Trump received ${byTrump[0].value.toFixed(1)}% of the vote. DC is a city, not a state, which is one reason why it looks so different. The next highest
              share of graduates is ${byCollege[byCollege.length - 2].value.toFixed(1)}%, in ${byCollege[byCollege.length - 2].label}.`,
            }),
            numeric({
              id: "outlier-r",
              points: 2,
              prompt: `Add a filter on [[college_pct]] with a highest value of **${MAX_COLLEGE}**. This keeps the 50 states and leaves out DC. What is **r** for [[trump_pct]] and [[college_pct]] now?`,
              reading: states.r(),
              explanation: `Without DC, r is ${states.r()} instead of ${r}. If your r did not change, check that the filter is on.`,
            }),
            choice({
              id: "outlier-meaning",
              points: 2,
              prompt: "What do you conclude about the effect of DC?",
              options: [
                "The relationship exists only because of DC",
                right("DC makes the relationship look somewhat stronger, but it is still very strong among the 50 states"),
                "DC has no effect, because it is only one of 51 cases",
                "The relationship changes direction without DC",
              ],
              explanation: `r moves from ${r} to ${states.r()}, which is closer to 0 but still very strong. DC lies at the end of the pattern, so it strengthens the correlation without creating it. In a report, you could give both numbers.`,
            }),
          ],
        ),
        section(
          "ecological",
          "States are not people",
          `Every point on your chart is a place, not a person. Using a pattern among places to draw conclusions about people is called the **ecological fallacy**. A state's result depends on everyone who lives there, and on everything else that makes it different from
          other states.`,
          [
            choice({
              id: "ecological-turnout",
              points: 3,
              prompt: `Across states, the share of residents born abroad ([[foreign_born]]) has almost no correlation with [[turnout]] (r = ${foreign.r()}). But in a survey of individual citizens, ${naturalized} of naturalized citizens voted, compared with ${birth} of citizens from birth. What does this show?`,
              options: [
                "One of the two datasets must be wrong",
                "The correlation proves that naturalized citizens vote as often as other citizens",
                right("A pattern, or a lack of one, among states can differ from the pattern among individual people"),
                "Individual surveys are less trustworthy than facts about states",
              ],
              explanation: `Both results can be true, because they answer different questions. States with many immigrants also differ from other states in many ways that affect turnout, and <<foreign_born>> includes residents who are not citizens and cannot vote. To learn about
              people, use data about people.`,
            }),
            written({
              id: "ecological-write",
              points: 4,
              prompt: "A classmate looks at your scatterplot of [[trump_pct]] and [[college_pct]] and writes: \"This proves that college graduates voted against Trump.\" In three or four sentences, explain what the chart does show, with one number, and why it does not prove this claim. Say what data you would need.",
              rubric: `1 point for a correct statement about **states**, with r, the slope or r-squared. 1 point for saying that the cases are states, so the chart does not show how individual graduates voted. 1 point for a reason, such as that people without degrees in those states may vote differently too, or that states differ in other ways. 1 point for naming the right data: a survey of individuals with their education and vote. Give full credit whether or not the student thinks the claim is likely to be true.`,
              sampleAnswer: `The chart shows that states with a larger share of college graduates gave Trump a smaller share of the vote (r = ${r}). But each point is a state, so we cannot see how graduates themselves voted. Perhaps people without degrees also vote differently in those states, or the states differ in other ways, such as how urban they are. The claim may be true, but to test it we would need a survey that asks individuals about both their education and their vote.`,
            }),
          ],
        ),
      ],
    };
  },
};
