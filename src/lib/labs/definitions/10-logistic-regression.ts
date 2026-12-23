import { analysis, choice, numeric, right, rightIf, section, written, type LabDefinition } from "../authoring/compose";
import { above, derived, need } from "../authoring/reading";

export const logisticRegression: LabDefinition = {
  id: "lab-10-logistic-regression",
  dataset: "cps2024",
  build({ crosstab, regression, describe }) {
    const college = regression("logit", "voted", ["college"]);
    const [noDegree, degree] = [college.chanceLow("college"), college.chanceHigh("college")];
    const table = crosstab("voted", "college");
    need(degree.text === table.pct("Voted", "Yes").text && noDegree.text === table.pct("Voted", "No").text, "The one-predictor model no longer matches the crosstab.");
    const oddsRatio = college.odds("college");
    const timesAsLikely = degree.exact / noDegree.exact;
    need(oddsRatio.exact > 3.5 && timesAsLikely < 1.5, "The odds ratio and the ratio of chances are no longer far apart.");

    const full = regression("logit", "voted", ["college", "age", "own_home"]);
    need(["college", "age", "own_home"].every((name) => full.p(name) < 0.001), "A predictor in the main model is no longer significant.");
    above(full.odds("own_home"), full.odds("age"), 0.8);
    const [age18, age85] = [full.chanceLow("age"), full.chanceHigh("age")];
    above(age85, age18, 15);
    const ageChange = derived([age85, age18], (high, low) => high - low, 1);
    const share = describe("voted").pct("Voted");
    const improvement = full.percentCorrect().exact - share.exact;
    need(improvement > 0.3 && improvement < 2, `The model now improves on guessing by ${improvement.toFixed(1)} points.`);

    const metro = regression("logit", "voted", ["metro"]);
    const metroControlled = regression("logit", "voted", ["metro", "college"]);
    const [metroAlone, metroHeld] = [metro.odds("metro"), metroControlled.odds("metro")];
    need(metro.p("metro") < 0.001 && metroAlone.exact > 1.15, "Living in a metropolitan area no longer predicts voting.");
    need(metroControlled.p("metro") > 0.2 && Math.abs(metroHeld.exact - 1) < 0.05, "The metropolitan odds ratio no longer falls to about 1.");

    return {
      title: "Logistic regression: modeling who votes",
      summary: "Model whether a person votes, and put odds ratios and predicted probabilities into words that anyone can understand.",
      objectives: [
        "Explain why an outcome with two values calls for logistic regression",
        "Interpret odds ratios above, near and below 1",
        "Turn a model into predicted probabilities",
        "Judge how well a model predicts, compared with simple guessing",
      ],
      topics: ["logistic regression", "odds ratios", "predicted probabilities", "voter turnout"],
      estimatedMinutes: 55,
      description: "Voting is a yes or no outcome. Logistic regression is the standard tool for studying such outcomes with several predictors at once. You will return to the survey of adult citizens and build a model of who votes.",
      sections: [
        section(
          "odds",
          "Odds and odds ratios",
          `Linear regression can predict impossible values for a yes or no outcome, such as a 110% chance of voting. **Logistic regression** keeps every predicted chance between 0% and 100%.

          Its results are usually given as **odds ratios**. The **odds** are the chance that something happens divided by the chance that it does not: a 75% chance is odds of 3 to 1. An odds ratio compares the odds of two groups, or the odds after a predictor goes
          up by one unit. Above 1 means higher odds, below 1 means lower odds, and exactly 1 means no difference.

          In the **Regression** tab, choose **Logistic**. PoliLab will model the chance of "Voted". Keep every predictor set to **As a number** in this lab, and leave weights on.`,
          [
            choice({
              id: "why-logit",
              points: 2,
              prompt: "Which of these outcomes calls for logistic regression?",
              options: [right("Whether a person is registered to vote"), "The percentage of a state's citizens who voted", "The number of hours a person works each week", "A person's age in years"],
              explanation: `Being registered has two possible values, yes or no. The others are numbers, so linear regression suits them. A turnout percentage can be confusing: for one person, voting is yes or no, but for a state, turnout is a number.`,
            }),
            analysis({
              id: "college-run",
              points: 2,
              prompt: "Run a **logistic** regression with [[voted]] as the outcome and [[college]] as the only predictor. Attach it.",
              spec: college.spec,
              explanation: "In the Regression tab, choose Logistic, put <<voted>> in Outcome, and add <<college>> under Predictors.",
            }),
            numeric({
              id: "college-or",
              points: 1,
              prompt: "In your logistic regression of [[voted]] on [[college]], with weights on, what is the **odds ratio** for having a bachelor's degree?",
              reading: oddsRatio,
              explanation: `The odds ratio is ${oddsRatio}. The next column, the coefficient, is on the scale of log odds (${college.b("college")}). It is what the model works with, but it is hard to put into words.`,
            }),
            numeric({
              id: "college-chance",
              points: 2,
              prompt: "Look at the table of predicted chances for the same model of [[voted]] on [[college]]. What is the predicted chance of voting for a person **with** a bachelor's degree?",
              unit: "%",
              reading: degree,
              explanation: `The chance goes from ${noDegree} without a degree to ${degree} with one. With a single yes or no predictor, these are the same percentages as in a crosstab. The model becomes useful when you add more predictors.`,
            }),
            choice({
              id: "or-meaning",
              points: 3,
              prompt: "Which statement about the odds ratio for a degree is correct?",
              options: [
                "People with a degree are about four times as likely to vote as people without one",
                "People with a degree are about 4 percentage points more likely to vote",
                rightIf(oddsRatio.exact > 3.5 && oddsRatio.exact < 4.5, "The odds of voting are about four times as high for people with a degree, but they are not four times as likely to vote"),
                "About 4% of the difference in voting is explained by education",
              ],
              explanation: `The odds are ${oddsRatio} times as high. But the chance goes from ${noDegree} to ${degree}, which is only ${timesAsLikely.toFixed(1)} times as high. Four times ${noDegree} would be far above 100%. Odds and chances move apart when the outcome is common, so
              reading an odds ratio as "times as likely" can be badly wrong.`,
            }),
          ],
        ),
        section(
          "several",
          "Several predictors at once",
          `With more predictors, each odds ratio compares people who are alike on the others. Remember what one unit is. For [[own_home]], one unit is the whole step from renting to owning. For [[age]], it is one year.

          The table of predicted chances makes effects easier to compare. It moves one predictor from its lowest value to its highest, and holds the others at their averages.`,
          [
            analysis({
              id: "full-run",
              points: 3,
              prompt: "Run a **logistic** regression with [[voted]] as the outcome and three predictors: [[college]], [[age]] and [[own_home]]. Attach it.",
              spec: full.spec,
              explanation: "Keep <<college>>, and use Add another predictor for <<age>> and <<own_home>>. Leave out any other predictor.",
            }),
            numeric({
              id: "home-or",
              points: 2,
              prompt: "In the model of [[voted]] with [[college]], [[age]] and [[own_home]], what is the odds ratio for living in an **owned home**?",
              reading: full.odds("own_home"),
              explanation: `The odds ratio is ${full.odds("own_home")}. Comparing people of the same age who either all have a degree or all do not, the odds of voting are about ${full.odds("own_home").exact.toFixed(0)} times as high for those in owned homes.`,
            }),
            choice({
              id: "age-or",
              points: 3,
              prompt: `The odds ratio for age is only ${full.odds("age")}. What should you conclude?`,
              options: [
                "Age has almost no effect on voting, because its odds ratio is close to 1",
                "Age matters less than homeownership, because its odds ratio is smaller",
                "Older people are less likely to vote",
                right("The effect of a single year is small, but it adds up to a large difference over a lifetime"),
              ],
              explanation: `One unit of age is just one year. From age 18 to 85, the predicted chance goes from ${age18} to ${age85}, a rise of ${ageChange} points. You cannot rank predictors by their odds ratios when they are measured in different units. Compare predicted chances instead.`,
            }),
            choice({
              id: "correct",
              points: 2,
              prompt: `This model predicts ${full.percentCorrect()} of people correctly. In the same data, ${share} of people voted. How good is the model at predicting who votes?`,
              options: [
                "Very good, because it is right about three times in four",
                right("Only slightly better than guessing that everyone voted"),
                "Worse than flipping a coin",
                "Perfect for voters, and wrong for all nonvoters",
              ],
              explanation: `If you guessed that everyone voted, you would be right for ${share} of people without any model. The model is right for ${full.percentCorrect()}, so it adds only ${improvement.toFixed(1)} points. A model can show clear relationships and still be
              poor at predicting individuals. Always compare "percent correct" with simple guessing.`,
            }),
          ],
        ),
        section(
          "controls",
          "Using controls",
          `In the lab on controlled comparisons, a difference in turnout between metropolitan and other areas mostly disappeared among people with the same education. Logistic regression can make the same check in one step, and it can handle many controls at once, where a crosstab
          would run out of cases.`,
          [
            numeric({
              id: "metro-alone",
              points: 1,
              prompt: "Start again with one predictor. Run a logistic regression of [[voted]] on [[metro]]. What is the odds ratio for living in a **metropolitan** area?",
              reading: metroAlone,
              explanation: `The odds ratio is ${metroAlone} (p < .001): without any controls, the odds of voting are somewhat higher in metropolitan areas.`,
            }),
            numeric({
              id: "metro-held",
              points: 2,
              prompt: "Now add [[college]] as a second predictor to the model of [[voted]] on [[metro]]. What is the odds ratio for living in a **metropolitan** area now?",
              reading: metroHeld,
              explanation: `The odds ratio falls to ${metroHeld}, very close to 1, which means no difference. Its p-value is ${metroControlled.pShown("metro")}.`,
            }),
            choice({
              id: "metro-meaning",
              points: 2,
              prompt: "What does this change tell you?",
              options: [
                "Living in a metropolitan area lowers the odds of voting",
                "Education does not matter once you know where someone lives",
                right("Among people with the same education, there is no clear difference in voting between the two kinds of area"),
                "The second model is wrong, because adding a predictor should not change the first one",
              ],
              explanation: `An odds ratio near 1 means no difference, not a negative effect. The first model gave the area credit for a difference that goes with education. This is the same conclusion as in the crosstab with a control variable. Education still matters: its odds
              ratio in this model is ${metroControlled.odds("college")}.`,
            }),
            written({
              id: "model-write",
              points: 4,
              prompt: "In four or five sentences, explain the results of your model with [[college]], [[age]] and [[own_home]] to a local election official who has never heard of odds ratios. Use predicted chances, explain what \"holding the others constant\" means, and give one reason for caution.",
              rubric: `2 points for correct predicted chances for at least two predictors, without calling an odds ratio "times as likely". 1 point for explaining in plain words what is held constant. 1 point for a sound caution: the model does not prove causes, it predicts individuals only slightly better than guessing, voting is self-reported, or other factors are left out.`,
              sampleAnswer: `We compared people who differ in one way but are otherwise average on the other two. The predicted chance of voting is ${full.chanceLow("college")} for people without a college degree and ${full.chanceHigh("college")} for people with one. It rises from ${age18} at age 18 to ${age85} at age 85, and it is ${full.chanceLow("own_home")} for people in rented homes and ${full.chanceHigh("own_home")} for people in owned homes. These are patterns, not proof that a degree or a home makes someone vote. The model also cannot tell you whether a particular person will vote: it does only slightly better than guessing that everyone does.`,
            }),
          ],
        ),
      ],
    };
  },
};
