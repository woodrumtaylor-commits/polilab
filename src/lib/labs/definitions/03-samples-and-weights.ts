import { analysis, choice, numeric, right, rightIf, section, written, type LabDefinition } from "../authoring/compose";
import { above, derived, need } from "../authoring/reading";

/**
 * Published figures, from outside the datasets (see docs/LABS.md for sources).
 * Adult citizens and the standard error are from the Census Bureau's report on the November 2024 supplement.
 */
const ADULT_CITIZENS_MILLIONS = 236.1;
const PUBLISHED_TURNOUT_SE = 0.3;

export const samplesAndWeights: LabDefinition = {
  id: "lab-03-samples-and-weights",
  dataset: "cps2024",
  build({ only, describe }, load) {
    const raceOff = describe("race", { weighted: false }).pct("White");
    const raceOn = describe("race").pct("White");
    above(raceOff, raceOn, 3);

    const turnout = describe("voted_census");
    const [estimate, low, high, margin] = [turnout.pct("Voted"), turnout.ciLow("Voted"), turnout.ciHigh("Voted"), turnout.margin("Voted")];
    const appSe = margin.exact / 1.96;
    need(PUBLISHED_TURNOUT_SE / appSe > 1.3 && PUBLISHED_TURNOUT_SE / appSe < 1.7, "The published margin is no longer about half as large again as PoliLab's.");

    const inState = (state: string) => describe("voted_census", { filters: [only("state", state)] });
    const small = inState("Rhode Island");
    const large = inState("California");
    const sizeRatio = large.total().exact / small.total().exact;
    const widthRatio = small.margin("Voted").exact / large.margin("Voted").exact;
    need(Math.abs(sizeRatio - 9) < 0.5 && Math.abs(widthRatio - 3) < 0.35, "The two states no longer show nine times the sample and a third of the margin.");

    const voted = describe("voted");
    const answer = describe("vote_answer");
    const noAnswer = answer.pct("No answer");
    above(voted.pct("Voted"), estimate, 5);

    const ballots = load("states2024").sum("total_votes");
    const official = (100 * ballots) / ADULT_CITIZENS_MILLIONS;
    need(Math.abs(official - estimate.exact) < 1, "The official count and the survey no longer agree closely.");
    const officialText = `${official.toFixed(1)}%`;
    const whole = derived([estimate], (value) => value, 0, "%");

    return {
      title: "Samples, weights and margins of error",
      summary: "See what survey weights do, how sure we can be about a turnout rate, and why two honest turnout figures can be ten points apart.",
      objectives: [
        "Explain what survey weights correct, and compare weighted and unweighted estimates",
        "Read a margin of error and a 95% confidence interval",
        "Explain how sample size affects precision",
        "Judge how the way turnout is measured changes the answer",
      ],
      topics: ["sampling", "survey weights", "confidence intervals", "measurement error", "voter turnout"],
      estimatedMinutes: 50,
      description: "Surveys talk to a sample in order to learn about a population. This lab looks at three things that stand between the two: who ends up in the sample, chance, and how the question is counted.",
      // Two questions ask for a margin of error, which only the reading states.
      showReadings: true,
      sections: [
        section(
          "weights",
          "What weights do",
          `The **population** here is all adult citizens living in American households. The **sample** is the people the survey reached. Some groups end up with too many people in the sample and others with too few. One
          reason is design: the survey interviews extra people in small states so that it can report on every state.

          A **survey weight** corrects for this. It says how many people in the population each person in the sample stands for. People from groups with too few interviews get larger weights. PoliLab applies the
          weights when **Use survey weights** is switched on.`,
          [
            numeric({
              id: "weights-off",
              points: 2,
              prompt: "In the **Describe** tab, choose [[race]] and switch **Use survey weights** off. What percentage of the sample is **White**?",
              unit: "%",
              reading: raceOff,
              explanation: `With weights off, ${raceOff} of the people interviewed are White (and not Hispanic). This describes the sample itself.`,
            }),
            numeric({
              id: "weights-on",
              points: 1,
              prompt: "Now switch **Use survey weights** back on. What percentage is **White** on [[race]] now?",
              unit: "%",
              reading: raceOn,
              explanation: `With weights on, the figure is ${raceOn}. This is the estimate for the population of adult citizens.`,
            }),
            choice({
              id: "weights-why",
              points: 2,
              prompt: "What does the difference between those two percentages tell you?",
              options: [
                "White people were less likely to answer the survey than other people",
                rightIf(raceOff.exact > raceOn.exact, "White people are a larger share of the sample than of the population, so on average their answers are given less weight"),
                "The survey made a mistake, and the weights remove the people counted in error",
                "The population changed between the two analyses",
              ],
              explanation: `White people are ${raceOff} of the sample but an estimated ${raceOn} of the population. On average they get smaller weights, which brings their share down. Nobody is removed: everyone still counts, but some count for more
              than others. The extra interviews in small states, many of which have mostly White populations, are one reason for the gap.`,
            }),
          ],
        ),
        section(
          "precision",
          "Margins of error",
          `Another sample would have given a slightly different result, just by chance. The **margin of error** says how large that chance error is likely to be. The estimate minus and plus the margin of error gives the **95%
          confidence interval**: a range of plausible values for the population. If we could repeat the survey many times and make an interval each time, about 95% of the intervals would contain the true
          value.

          For a percentage, you can find both under **What this shows**, for the largest category. Pointing at a bar in the chart also shows its interval.

          PoliLab treats the survey as a simple weighted sample. In fact, the Census Bureau samples clusters of nearby homes and interviews whole households, so people in the sample are more alike than a simple sample would be. For the
          national turnout rate, the Bureau's own margin of error is about one and a half times as large as the one you will see here. Take PoliLab's intervals as a little too narrow.`,
          [
            analysis({
              id: "ci-run",
              points: 2,
              prompt: "Describe [[voted_census]] with weights **on** and no filter, and attach the result.",
              spec: turnout.spec,
              require: { requireWeights: true },
              explanation: "Choose Describe, put <<voted_census>> in the Variable box, and check that Use survey weights is on. With weights off you would describe only the people interviewed.",
            }),
            numeric({
              id: "ci-low",
              points: 2,
              prompt: "What is the **lower end** of the 95% confidence interval for the percentage who **Voted**, on [[voted_census]] with weights on?",
              hint: "Look in the sentence about the margin of error under What this shows.",
              unit: "%",
              reading: low,
              explanation: `The estimate is ${estimate}, and the interval runs from ${low} to ${high}. The lower end is the estimate minus the margin of error of about ${margin} points.`,
            }),
            choice({
              id: "ci-meaning",
              points: 2,
              prompt: "What does this 95% confidence interval tell you?",
              options: [
                "95% of adult citizens gave an answer in this range",
                "In 95% of the states, turnout was in this range",
                "The survey's answers are 95% accurate",
                right("The turnout rate we would get by asking every adult citizen in the same way is plausibly in this range"),
              ],
              explanation: `The interval is about one number: the turnout rate in the whole population, measured in this way. It allows for chance in who was sampled. It says nothing about how individual people or states are spread out, and it
              does not cover other errors, such as people who say they voted but did not.`,
            }),
            numeric({
              id: "ci-state",
              points: 2,
              prompt: "Stay with [[voted_census]], with weights on, and add a filter that keeps only **Rhode Island** on [[state]]. What is the **margin of error** for the percentage who Voted?",
              unit: "percentage points",
              reading: small.margin("Voted"),
              explanation: `The margin of error is about ${small.margin("Voted")} percentage points, so the interval runs from ${small.ciLow("Voted")} to ${small.ciHigh("Voted")}. That is far wider than the national one, because only ${small.total()} people were interviewed in Rhode Island.`,
            }),
            choice({
              id: "ci-size",
              points: 2,
              prompt: `The survey interviewed ${small.total()} people in Rhode Island and ${large.total()} in California, about nine times as many. Change the filter to California and compare the margins of error. What do you find?`,
              options: [
                "California's margin is about one ninth of Rhode Island's",
                right("California's margin is about one third of Rhode Island's"),
                "The margins are about the same, because both are 95% intervals",
                "California's margin is larger, because more people live there",
              ],
              explanation: `California's margin of error is ${large.margin("Voted")} points against ${small.margin("Voted")} in Rhode Island, about one third. The margin shrinks with the **square root** of the sample size, and the square root of nine is three. So
              precision is expensive: to halve a margin of error you need about four times as many interviews. What matters is the size of the sample, not the size of the state.`,
            }),
          ],
        ),
        section(
          "measurement",
          "Two turnout rates",
          `Margins of error cover only chance. How something is measured can matter more. The dataset has two versions of turnout, built from the same question. They treat people who gave no answer
          in different ways: they said "don't know", refused, or were never interviewed about voting. Read both codebook entries, [[voted]] and [[voted_census]], before you go on.`,
          [
            numeric({
              id: "measure-voted",
              points: 1,
              prompt: "Remove the filter and describe [[voted]], with weights on. What percentage **Voted**?",
              unit: "%",
              reading: voted.pct("Voted"),
              explanation: `The figure is ${voted.pct("Voted")}, against ${estimate} on <<voted_census>>. If yours is different, check that the filter for a single state is gone.`,
            }),
            choice({
              id: "measure-why",
              points: 3,
              prompt: "Why is this percentage higher than the one for [[voted_census]]?",
              options: [
                right("<<voted>> leaves out people who gave no answer, while <<voted_census>> counts them as not voting"),
                "<<voted>> was checked against official voting records, while <<voted_census>> was not",
                "<<voted>> includes only registered voters, while <<voted_census>> includes everyone",
                "The difference is within the margin of error, so it is due to chance",
              ],
              explanation: `Both variables have the same voters. What changes is the base: ${noAnswer} of adult citizens gave no answer. Leaving them out makes the base smaller and the percentage higher. The gap is many times the margin of error, so it
              is not chance. It is a decision about measurement.`,
            }),
            choice({
              id: "measure-official",
              points: 3,
              prompt: `States counted about ${ballots.toFixed(1)} million votes for president. That is ${officialText} of the ${ADULT_CITIZENS_MILLIONS} million adult citizens the survey represents, close to the ${estimate} on [[voted_census]]. Which conclusion is justified?`,
              options: [
                "Each person's answer about voting must be accurate",
                "The people who gave no answer must all be nonvoters",
                right("The overall rate looks about right, but errors in both directions could be canceling out"),
                "The survey is not needed, because it only repeats the official count",
              ],
              explanation: `The two totals agree, and that is reassuring. But some people say they voted when they did not, and some of those who gave no answer did vote. These errors push in opposite directions, so the total can be right while some
              answers are wrong. And the official count cannot replace the survey: it does not say how turnout differs by age or education.`,
            }),
            written({
              id: "measure-write",
              points: 4,
              prompt: `A news site writes: "${voted.pct("Voted").exact.toFixed(0)}% of American citizens voted in 2024, according to the Census Bureau." In three or four sentences, explain what this figure leaves out, which figure you would report instead, and one reason to stay careful even with that one. Use numbers from this section.`,
              rubric: `1 point for saying that ${voted.pct("Voted")} leaves out people who gave no answer. 1 point for giving their share (${noAnswer}) or the other rate (${estimate}). 1 point for recommending the lower figure with a reason, such as its match with official counts or that it covers all adult citizens. 1 point for a sound caution: self-reports may be wrong, some of those with no answer did vote, or the margin of error.`,
              sampleAnswer: `The ${voted.pct("Voted")} figure covers only people who answered yes or no. It leaves out the ${noAnswer} of adult citizens who gave no answer. I would report about ${whole}, which counts everyone and is close to the official vote count (${officialText} of adult citizens). Even so, it depends on people telling the truth about voting, and some of those counted as nonvoters because they gave no answer probably did vote.`,
            }),
          ],
        ),
      ],
    };
  },
};
