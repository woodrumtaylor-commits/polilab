import { analysis, choice, numeric, right, rightIf, section, written, type LabDefinition } from "../authoring/compose";
import { derived, need } from "../authoring/reading";

export const multipleRegression: LabDefinition = {
  id: "lab-09-multiple-regression",
  dataset: "states2024",
  build({ regression, correlation }) {
    const income = regression("ols", "trump_pct", ["med_income"]);
    const incomeAlone = income.b("med_income");
    need(income.p("med_income") < 0.001, "Income alone no longer predicts the vote.");
    const perTen = Math.abs(incomeAlone.exact * 10).toFixed(1);

    const both = regression("ols", "trump_pct", ["med_income", "college_pct"]);
    const incomeControlled = both.b("med_income");
    const collegeControlled = both.b("college_pct");
    need(both.p("med_income") > 0.15 && Math.abs(incomeControlled.exact) < Math.abs(incomeAlone.exact) / 3, "Income still matters once education is controlled.");
    need(both.p("college_pct") < 0.001, "Education no longer matters once income is controlled.");
    const overlap = correlation("college_pct", "med_income").r();
    need(overlap.exact > 0.7, "Income and education are no longer closely related across states.");

    const better = regression("ols", "trump_pct", ["college_pct", "white_pct"]);
    need(better.p("white_pct") < 0.01 && better.b("white_pct").exact > 0, "The white share no longer adds to the model.");
    const prediction = derived([better.intercept(), better.b("college_pct"), better.b("white_pct")], (a, b, c) => a + b * 40 + c * 60, 0, "%");

    const extra = regression("ols", "trump_pct", ["college_pct", "white_pct", "med_income"]);
    need(extra.p("med_income") > 0.3 && better.adjR2().exact - extra.adjR2().exact > 0.002, "Adding income no longer lowers adjusted R-squared visibly.");
    need(better.adjR2().exact - both.adjR2().exact > 0.03, "The model with the white share is no longer clearly better.");

    return {
      title: "Multiple regression",
      summary: "Find out whether richer states voted differently in 2024 because of their income or their education, by putting both in one model.",
      objectives: [
        "Interpret a regression coefficient while other variables are held constant",
        "Explain why a coefficient can change when another variable is added",
        "Use p-values and confidence intervals for coefficients",
        "Compare models with adjusted R-squared",
      ],
      topics: ["multiple regression", "control variables", "coefficients", "R-squared", "adjusted R-squared"],
      estimatedMinutes: 55,
      description: "You will explain Donald Trump's share of the vote across the 50 states and DC with several variables at once. The same method would work for any outcome that is a number.",
      sections: [
        section(
          "one",
          "Starting with one predictor",
          `Regression predicts an outcome from one or more **predictors**. Each predictor has a **coefficient**: the predicted change in the outcome when that predictor goes up by one unit. With one predictor, the coefficient is the slope of the line from the previous lab.

          In the **Regression** tab, choose **Linear (OLS)**. OLS stands for ordinary least squares, the method that finds the best-fitting line. Keep every predictor set to **As a number** in this lab.`,
          [
            analysis({
              id: "income-run",
              points: 2,
              prompt: "Run a linear regression with [[trump_pct]] as the outcome and [[med_income]] as the only predictor. Attach it.",
              spec: income.spec,
              explanation: "In the Regression tab, choose Linear (OLS), put <<trump_pct>> in Outcome, and add <<med_income>> under Predictors.",
            }),
            numeric({
              id: "income-b",
              points: 1,
              prompt: "In your regression of [[trump_pct]] on [[med_income]], what is the coefficient for median household income?",
              reading: incomeAlone,
              explanation: `The coefficient is ${incomeAlone}. Keep the minus sign: it says that Trump's share was lower in states with higher incomes.`,
            }),
            choice({
              id: "income-units",
              points: 2,
              prompt: "Median income is measured in thousands of dollars. What does the model predict when you compare two states whose median incomes differ by **$10,000**?",
              options: [
                `Trump's share is about ${Math.abs(incomeAlone.exact).toFixed(1)} percentage points lower in the richer state`,
                `Trump's share is about ${perTen} percentage points higher in the richer state`,
                right(`Trump's share is about ${perTen} percentage points lower in the richer state`),
                `Trump's share is about ${perTen} percent of the vote in the richer state`,
              ],
              explanation: `One unit is $1,000, so $10,000 is 10 units, and 10 × ${incomeAlone} is about −${perTen} percentage points. Before you interpret a coefficient, always check what one unit is.`,
            }),
          ],
        ),
        section(
          "control",
          "Holding another variable constant",
          `Richer states also have more college graduates: across states, the correlation between the two is ${overlap}. So is it income or education that goes with the vote? **Multiple regression** puts both in the same model. Each coefficient then compares states that
          differ on that predictor but are alike on the others. This is called **controlling for**, or holding constant, the other variables.

          The p-value tests the null hypothesis that a coefficient is 0. These are all the states, not a random sample, so treat the test as a rough guide to whether a pattern stands out from the noise.`,
          [
            analysis({
              id: "both-run",
              points: 3,
              prompt: "Add a second predictor. Run a linear regression with [[trump_pct]] as the outcome and both [[med_income]] and [[college_pct]] as predictors. Attach it.",
              spec: both.spec,
              explanation: "Keep <<med_income>>, and use Add another predictor for <<college_pct>>. The order of the predictors makes no difference.",
            }),
            numeric({
              id: "both-income",
              points: 2,
              prompt: "In the model of [[trump_pct]] with both [[med_income]] and [[college_pct]], what is the coefficient for **median household income**?",
              reading: incomeControlled,
              explanation: `It is now ${incomeControlled}, much closer to 0 than the ${incomeAlone} it was alone.`,
            }),
            choice({
              id: "both-why",
              points: 3,
              prompt: `The p-value for income is now ${both.pShown("med_income")}. What happened to income when education was added?`,
              options: [
                right("Among states with similar shares of college graduates, income has little relationship with the vote. Alone, income was mostly standing in for education"),
                "Income was calculated incorrectly in the first model",
                "Adding any predictor always makes the others smaller",
                "Income causes education, so its coefficient has to be 0",
              ],
              explanation: `In the first model, income got credit for a difference that goes with education, because rich states also have many graduates. With education held constant, what is left for income is small and cannot be told apart from 0. A coefficient does not always
              shrink when you add a predictor: it can also stay the same or grow.`,
            }),
            choice({
              id: "both-college",
              points: 2,
              prompt: `The coefficient for [[college_pct]] in this model is ${collegeControlled}. Which reading is correct?`,
              options: [
                `College graduates were ${Math.abs(collegeControlled.exact).toFixed(2)}% less likely to vote for Trump`,
                `Education explains ${Math.abs(collegeControlled.exact).toFixed(2)}% of the vote`,
                "If a state opened more colleges, Trump's share would fall by that amount",
                rightIf(collegeControlled.exact < 0, `Comparing states with the same median income, each additional point of college graduates goes with a Trump share about ${Math.abs(collegeControlled.exact).toFixed(1)} points lower`),
              ],
              explanation: `A coefficient in multiple regression compares cases that are alike on the other predictors, here states with the same income. The cases are states, so it says nothing about how individual graduates voted. And it describes differences between states, not what
              would happen if one state changed.`,
            }),
          ],
        ),
        section(
          "fit",
          "Which model is better?",
          `**R-squared** is the share of the variation in the outcome that all the predictors account for together. It can never go down when you add a predictor, even a useless one. **Adjusted R-squared** includes a penalty for each predictor, so it goes up only if the new one
          adds enough to be worth it. Use it to compare models that have the same outcome.`,
          [
            numeric({
              id: "fit-adj",
              points: 2,
              prompt: "Take out income. Run a linear regression of [[trump_pct]] on [[college_pct]] and [[white_pct]]. What is the **adjusted** R-squared?",
              reading: better.adjR2(),
              explanation: `The adjusted R-squared is ${better.adjR2()}, up from ${both.adjR2()} for the model with income and education. If you entered ${better.r2()}, you read the R-squared without the adjustment.`,
            }),
            numeric({
              id: "fit-predict",
              points: 3,
              prompt: "Use this model of [[trump_pct]] to predict Trump's percentage in a state where [[college_pct]] is **40** and [[white_pct]] is **60**.",
              hint: "Prediction = intercept + (first coefficient × 40) + (second coefficient × 60).",
              unit: "%",
              reading: prediction,
              explanation: `${better.intercept()} + (${better.b("college_pct")} × 40) + (${better.b("white_pct")} × 60) comes to about ${prediction}. Every predictor adds its own part, and the intercept is always included.`,
            }),
            choice({
              id: "fit-compare",
              points: 3,
              prompt: "Now add [[med_income]] as a third predictor to that model. What happens, and what should you conclude?",
              options: [
                "R-squared goes up, so the model with three predictors is better",
                right("Adjusted R-squared goes down, so income adds too little to be worth including"),
                "Adjusted R-squared goes up, so all three predictors belong in the model",
                "R-squared goes down, so income makes the predictions worse",
              ],
              explanation: `Adjusted R-squared falls from ${better.adjR2()} to ${extra.adjR2()}, and the p-value for income is ${extra.pShown("med_income")}. R-squared hardly moves (${better.r2()} and ${extra.r2()}), and it can never fall, so it cannot be used to decide. A simpler
              model that predicts just as well is easier to understand and to explain.`,
            }),
            written({
              id: "fit-write",
              points: 4,
              prompt: "A columnist writes: \"Rich states voted against Trump because of their money.\" In three or four sentences, use your first two models to respond. Give the coefficient for income in each, explain what changed, and mention one limit of your analysis.",
              rubric: `1 point for both income coefficients. 1 point for explaining that the second compares states with similar education. 1 point for the conclusion: income by itself has little relationship with the vote once education is held constant. 1 point for a real limit: other variables are left out, the cases are states and not people, there are only 51 cases, or income and education are closely related and hard to separate.`,
              sampleAnswer: `By itself, income does go with the vote: each additional $1,000 of median income goes with a Trump share ${incomeAlone.text.replace("\u2212", "")} points lower. But once the share of college graduates is held constant, the coefficient shrinks to ${incomeControlled} and cannot be told apart from 0 (p = ${both.pShown("med_income")}). So the pattern seems to have more to do with education than with money. Still, this compares states, not people, and other differences between states are left out of the model.`,
            }),
          ],
        ),
      ],
    };
  },
};
