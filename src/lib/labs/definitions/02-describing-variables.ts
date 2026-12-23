import { analysis, choice, numeric, right, rightIf, section, written, type LabDefinition } from "../authoring/compose";
import { above, derived, need } from "../authoring/reading";

export const describingVariables: LabDefinition = {
  id: "lab-02-describing-variables",
  dataset: "cps2024",
  build({ only, describe }) {
    const educ = describe("educ");
    const someCollege = educ.cumulative("Some college or associate degree");
    const highSchool = educ.cumulative("High school graduate");
    need(highSchool.exact < 48 && someCollege.exact > 52, "The median education category is too close to call.");

    const household = describe("household_size");
    above(household.mean(), household.median(), 0.3);

    const income = describe("income_k");
    need(income.median().exact < 145, "The cap on income now affects the median.");

    const age = describe("age");
    const iqr = derived([age.q3(), age.q1()], (high, low) => high - low, 0);

    const selfEmployed = describe("hours", { filters: [only("work_class", "Self-employed")] });
    const government = describe("hours", { filters: [only("work_class", "Government")] });
    above(selfEmployed.sd(), government.sd(), 3);
    need(Math.abs(selfEmployed.mean().exact - government.mean().exact) < 2, "The two groups no longer have similar means.");

    return {
      title: "Describing one variable: center and spread",
      summary: "Summarize education, household size, income, age and working hours, and learn which summary suits which kind of variable.",
      objectives: [
        "Read percentages and cumulative percentages in a frequency table",
        "Find the mode, median and mean, and choose the one that suits a variable's level of measurement",
        "Explain why the mean and the median can differ",
        "Describe spread with the interquartile range and the standard deviation",
      ],
      topics: ["mode, median and mean", "skewed distributions", "standard deviation", "interquartile range"],
      estimatedMinutes: 45,
      description: "You will describe American adult citizens one variable at a time. Good descriptions come before any explanation: you need to know what is typical, and how much people differ, before asking why.",
      sections: [
        section(
          "categories",
          "Summarizing categories",
          `The **mode** is the most common value. It works for any variable. The **median** is the middle value: line everyone up from lowest to highest, and take the person halfway along.
          The median needs values that can be put in order, so it works for ordinal and interval variables but not for nominal ones.

          In a frequency table, the **cumulative percentage** adds up the percentages from the lowest category to the current one. The median is in the first category where the
          cumulative percentage reaches 50%.`,
          [
            analysis({
              id: "educ-run",
              points: 2,
              prompt: "In the **Describe** tab, make a frequency table of [[educ]] and attach it. Leave weights on in this whole lab.",
              spec: educ.spec,
              explanation: "Choose Describe and put <<educ>> in the Variable box.",
            }),
            numeric({
              id: "educ-cumulative",
              points: 2,
              prompt: "In your table of [[educ]], what is the **cumulative** percentage for **Some college or associate degree**?",
              unit: "%",
              reading: someCollege,
              explanation: `The cumulative column shows ${someCollege}. That is the share of adult citizens with an associate degree or less, or in other words without a bachelor's degree. If you entered
              ${educ.pct("Some college or associate degree")}, you read the Percent column, which covers that one category only.`,
            }),
            choice({
              id: "educ-median",
              points: 2,
              prompt: "What is the **median** level of education?",
              options: ["High school graduate, because it is the largest category", right("Some college or associate degree"), "Bachelor's degree", "There is no median, because education is measured in categories"],
              explanation: `The cumulative percentage is ${highSchool} at High school graduate and passes 50% in the next category, so the middle person has some college or an associate degree. The largest category is the mode, not
              the median. Ordered categories do have a median, because people can be lined up from lowest to highest.`,
            }),
            choice({
              id: "nominal-summary",
              points: 2,
              prompt: "Which of these can you use to say what is typical for [[marital]]?",
              options: ["The mean", "The median", "The mean or the median, because the categories are stored as numbers", right("The mode")],
              explanation: `Marital status is nominal: its categories have no order. There is no middle, and averaging the code numbers would give a figure with no meaning. That leaves the mode, the most common category.`,
            }),
          ],
        ),
        section(
          "center",
          "Mean and median",
          `For interval variables you can also use the **mean**, or average: add up all the values and divide by the number of cases. Every value pulls on the mean, so a few very large values can
          raise it a lot. The median depends only on the middle of the line, so it hardly moves.

          When a distribution has a long tail of high values, it is **skewed to the right**, and the mean is usually higher than the median. Comparing the two is a quick way to spot this.`,
          [
            numeric({
              id: "household-mean",
              points: 1,
              prompt: "Describe [[household_size]], with weights on. What is the **mean**?",
              unit: "people",
              reading: household.mean(),
              explanation: `The summary table shows a mean of ${household.mean()} people. No household has that many people, and that is fine: a mean does not have to be a value anyone has.`,
            }),
            numeric({
              id: "household-median",
              points: 1,
              prompt: "In the same summary of [[household_size]], what is the **median**?",
              unit: "people",
              reading: household.median(),
              explanation: `The median is ${household.median()}: at least half of adult citizens live in a household of ${household.median()} people or fewer.`,
            }),
            choice({
              id: "household-skew",
              points: 2,
              prompt: "Why is the mean of household size higher than the median?",
              options: ["Most people live in households larger than the mean", "Household size is an ordinal variable", right("Some people live in very large households, and these pull the mean up"), "The survey left out people who live alone"],
              explanation: `The largest households have many more people than the typical one, but no household can have fewer than one. This long tail on the high side pulls the mean (${household.mean()}) above the median (${household.median()}). It
              does not mean that most people are above the average: when the tail is on the high side, most are usually below it.`,
            }),
            choice({
              id: "income-cap",
              points: 3,
              prompt: `Open the codebook entry for [[income_k]]. Every family with an income of $150,000 or more is recorded as exactly 150. Suppose we learned the true incomes of those families. What would happen to the mean and the median, now ${income.mean()} and ${income.median()}?`,
              options: [right("The mean would rise, and the median would stay the same"), "Both would rise by the same amount", "The median would rise, and the mean would stay the same", "Neither would change, because the number of families is the same"],
              explanation: `The families at the cap would get higher values, so the average must rise. The median would not move: those families were already in the top half, and they still are. This is why the median is the usual
              choice for incomes, and why the mean of a capped variable is too low.`,
            }),
          ],
        ),
        section(
          "spread",
          "Spread",
          `Two groups can have the same average and still be very different. **Spread** says how much the values differ.

          The **interquartile range** is the distance between the 25th and the 75th percentile, so it covers the middle half of the cases. The **standard deviation** is roughly how far a typical case
          is from the mean. For both, a larger number means that people differ more.

          To describe just one group, add a filter under **Who is included**.`,
          [
            numeric({
              id: "age-sd",
              points: 1,
              prompt: "Describe [[age]], with weights on and no filter. What is the **standard deviation**?",
              unit: "years",
              reading: age.sd(),
              explanation: `The standard deviation is ${age.sd()} years. The mean age is ${age.mean()}, so a typical adult citizen is very roughly ${age.sd().exact.toFixed(0)} years older or younger than that.`,
            }),
            numeric({
              id: "age-iqr",
              points: 2,
              prompt: "In the same summary of [[age]], find the ages at the 25th and the 75th percentile. How many years apart are they?",
              unit: "years",
              reading: iqr,
              explanation: `The middle half of adult citizens are between ${age.q1()} and ${age.q3()} years old, so the interquartile range is ${age.q3()} − ${age.q1()} = ${iqr} years.`,
            }),
            numeric({
              id: "hours-sd",
              points: 2,
              prompt: `Describe [[hours]]. Under **Who is included**, add a filter that keeps only **Self-employed** people on [[work_class]]. What is the **standard deviation** of their working hours?`,
              unit: "hours",
              reading: selfEmployed.sd(),
              explanation: `With the filter on, the standard deviation is ${selfEmployed.sd()} hours. If you got ${describe("hours").sd()}, the filter was missing and you described all workers.`,
            }),
            choice({
              id: "hours-compare",
              points: 2,
              prompt: `Government workers work ${government.mean()} hours a week on average, with a standard deviation of ${government.sd()}. Compare this with the mean and standard deviation you found for the self-employed. Which statement is supported?`,
              options: [
                "Self-employed people work far more hours on average",
                "The averages are close, so the two groups work much the same hours",
                rightIf(selfEmployed.sd().exact > government.sd().exact, "The averages are close, but hours differ much more among the self-employed"),
                "The averages are close, but hours differ much more among government workers",
              ],
              explanation: `The self-employed average ${selfEmployed.mean()} hours, close to the ${government.mean()} of government workers. But their standard deviation is ${selfEmployed.sd()} against ${government.sd()}: many self-employed people work very
              long or very short weeks. Looking only at averages would hide this.`,
            }),
            written({
              id: "age-write",
              points: 4,
              prompt: "In two or three sentences, describe the ages of adult citizens using your summary of [[age]]. Give one measure of center and one measure of spread, and say in plain words what each tells the reader.",
              rubric: `1 point for a correct mean or median. 1 point for a correct standard deviation, or the 25th and 75th percentiles. 1 point for explaining the center in plain words, and 1 point for explaining the spread in plain words. Take off a point if units are missing.`,
              sampleAnswer: `The median age of adult citizens is ${age.median()} years: half are that age or younger, and half are that age or older. Ages differ a lot. The middle half of adult citizens are between ${age.q1()} and ${age.q3()}, which means that a quarter are ${age.q1()} or younger and a quarter are ${age.q3()} or older. (The mean, ${age.mean()}, with a standard deviation of ${age.sd()} years, is also a good answer.)`,
            }),
          ],
        ),
      ],
    };
  },
};
