import { analysis, choice, numeric, right, section, written, type LabDefinition } from "../authoring/compose";
import { above, gap, need } from "../authoring/reading";

export const crosstabs: LabDefinition = {
  id: "lab-04-crosstabs",
  dataset: "cps2024",
  build({ crosstab }) {
    const byAge = crosstab("voted", "age4");
    const ages = ["18-29", "30-44", "45-64", "65 or older"].map((group) => byAge.pct("Voted", group));
    ages.slice(1).forEach((value, i) => above(value, ages[i], 2));
    const [young, , , old] = ages;
    const votersOld = byAge.rowPct("Voted", "65 or older");
    const votersYoung = byAge.rowPct("Voted", "18-29");

    const levels = ["Less than high school", "High school graduate", "Some college or associate degree", "Bachelor's degree", "Advanced degree"];
    const byEduc = crosstab("voted", "educ");
    const educ = levels.map((level) => byEduc.pct("Voted", level));
    const steps = educ.slice(1).map((value, i) => gap(value, educ[i]));
    steps.slice(1).forEach((step, i) => above(steps[i], step, 2));

    const method = crosstab("vote_method", "region");
    const regions = ["Northeast", "Midwest", "South", "West"];
    const mail = regions.map((region) => method.pct("By mail", region));
    const early = regions.map((region) => method.pct("In person before Election Day", region));
    const electionDay = regions.map((region) => method.pct("In person on Election Day", region));
    need(mail[3].exact > 60 && mail.slice(0, 3).every((value) => value.exact < 30), "Mail voting is no longer a mostly Western pattern.");

    const byResidence = crosstab("voted", "residence");
    const stays = ["Less than 1 year", "1-2 years", "3-4 years", "5 years or longer"].map((time) => byResidence.pct("Voted", time));
    stays.slice(1).forEach((value, i) => above(value, stays[i], 2));

    return {
      title: "Crosstabs: who votes?",
      summary: "Compare turnout across age groups, education levels and years at the same address, and learn which way to read the percentages.",
      objectives: [
        "Tell the dependent variable from the independent variable in a research question",
        "Set up a crosstab and compare column percentages",
        "Tell a column percentage from a row percentage, and put each into words",
        "Describe the direction and size of a relationship",
      ],
      topics: ["dependent and independent variables", "crosstabs", "column percentages", "voter turnout"],
      estimatedMinutes: 50,
      description: "Most questions in political science are comparisons: is one group more likely to do something than another? A crosstab, short for cross-tabulation, is the basic tool for answering them.",
      sections: [
        section(
          "setup",
          "Setting up a comparison",
          `The **dependent variable** is the outcome you want to explain. The **independent variable** is what you think it depends on. In "Does age affect whether people vote?", voting depends on age, so voting is the dependent variable.

          In PoliLab's **Crosstab** tab, the outcome goes in the rows, and the groups you compare go in the columns. The percentages then add up to 100% **down each column**. To read the table, pick one row, such as "Voted", and compare the
          percentages **across** it. Leave weights on in this lab.`,
          [
            choice({
              id: "setup-roles",
              points: 2,
              prompt: "A researcher asks: \"Are people who own their home more likely to vote than people who rent?\" Which statement is right?",
              options: [
                "Voting is the independent variable, because people choose freely whether to vote",
                "Homeownership is the dependent variable, because it is named first",
                "Both are dependent variables, because they are related",
                right("Voting is the dependent variable, and homeownership is the independent variable"),
              ],
              explanation: `The question treats voting as the outcome that might depend on homeownership, so voting is dependent. The order of words does not matter. Try the sentence "___ depends on ___": "voting depends on homeownership" fits the question, and the reverse does not.`,
            }),
            analysis({
              id: "age-run",
              points: 3,
              prompt: "Do older citizens vote more? Make a crosstab with [[voted]] as the outcome (rows) and [[age4]] as the groups to compare (columns). Attach it.",
              spec: byAge.spec,
              explanation: "Voting is the outcome, so <<voted>> goes in Outcome. Age defines the groups, so <<age4>> goes in Groups to compare. If you swapped them, the columns would show the ages of voters and nonvoters, which answers a different question.",
            }),
            numeric({
              id: "age-young",
              points: 1,
              prompt: "In your table of [[voted]] by [[age4]], with weights on, what percentage of **18 to 29 year olds** voted?",
              unit: "%",
              reading: young,
              explanation: `Go down the 18-29 column to the Voted row: ${young}.`,
            }),
            numeric({
              id: "age-gap",
              points: 2,
              prompt: "In the same table of [[voted]] by [[age4]], how many percentage points higher was turnout among people **65 or older** than among **18 to 29 year olds**?",
              unit: "percentage points",
              reading: gap(old, young),
              explanation: `${old} of people 65 or older voted, against ${young} of those 18 to 29. The difference is ${gap(old, young)} **percentage points**. It is not "${gap(old, young)} percent": that would mean ${gap(old, young)}% of ${young}, which is much less.`,
            }),
          ],
        ),
        section(
          "direction",
          "Percentage of whom?",
          `Every percentage has a base, the group that makes up 100%. In a **column percentage** the base is the column, such as people aged 18 to 29. In a **row percentage** the base is the row, such as voters. Both are correct, but they answer different
          questions. In a sentence, the base usually follows the word "of" or "among".

          Above your table, you can change **Down columns** to **Across rows** to see the row percentages.`,
          [
            numeric({
              id: "row-percent",
              points: 2,
              prompt: "Keep the table of [[voted]] by [[age4]], with weights on, and change the percentages to **Across rows**. **Among people who voted**, what percentage were 65 or older?",
              unit: "%",
              reading: votersOld,
              explanation: `In the Voted row, the 65 or older column shows ${votersOld}. The base is now voters. If you answered ${old}, you gave the column percentage: the share of older people who voted.`,
            }),
            choice({
              id: "row-words",
              points: 2,
              prompt: `The table shows ${young} as a column percentage and ${votersYoung} as a row percentage for 18 to 29 year olds who voted. Which sentence is correct?`,
              options: [
                `${young} of voters were 18 to 29`,
                right(`${young} of 18 to 29 year olds voted, and ${votersYoung} of voters were 18 to 29`),
                `${votersYoung} of 18 to 29 year olds voted, and ${young} of voters were 18 to 29`,
                `${votersYoung} of adult citizens were 18 to 29 and voted`,
              ],
              explanation: `The column percentage has young people as its base, so ${young} of them voted. The row percentage has voters as its base, so ${votersYoung} of voters were young. The last option would need all adult citizens as the base.`,
            }),
            choice({
              id: "row-which",
              points: 2,
              prompt: `A classmate says: "Only ${votersYoung} of voters were 18 to 29, so young people are very unlikely to vote." What is wrong with this?`,
              options: [
                right("That figure also depends on how many young people there are, so it does not show how likely a young person is to vote"),
                "Nothing: a low share of voters means low turnout",
                "The figure should have been calculated without weights",
                "Voting should be the independent variable",
              ],
              explanation: `A small group makes up a small share of voters even if everyone in it votes. To learn how likely young people are to vote, use young people as the base: ${young} of them voted. As a rule, make the percentages add up to 100% within the
              groups you are comparing.`,
            }),
          ],
        ),
        section(
          "patterns",
          "Describing a pattern",
          `When both variables have an order, a relationship can have a direction. It is **positive** if higher values of one go with higher values of the other, and **negative** if higher values of one go with lower values of the other. Say how large the
          differences are, not only that they exist.

          When the outcome has no order, such as the way people voted, there is no direction. Compare one row at a time, and look for the groups that stand out.`,
          [
            analysis({
              id: "educ-run",
              points: 2,
              prompt: "Make a crosstab with [[voted]] as the outcome (rows) and [[educ]] as the groups to compare (columns). Attach it.",
              spec: byEduc.spec,
              explanation: "<<voted>> goes in Outcome, and <<educ>> goes in Groups to compare.",
            }),
            choice({
              id: "educ-pattern",
              points: 2,
              prompt: "Which statement does the table support?",
              options: [
                "Turnout rises by about the same amount with each step up in education",
                "Turnout rises with education until a bachelor's degree, and then falls",
                right("Turnout rises with each step up in education, and the steps get smaller"),
                "Turnout is about the same at every level above high school",
              ],
              explanation: `Turnout goes from ${educ[0]} to ${educ[1]}, ${educ[2]}, ${educ[3]} and ${educ[4]}. It rises each time, so the relationship is positive. But the first step is ${steps[0]} points and the last only ${steps[3]}. Always look at the
              whole row, not only at its two ends.`,
            }),
            numeric({
              id: "method-west",
              points: 2,
              prompt: "Now make a crosstab with [[vote_method]] as the outcome (rows) and [[region]] as the groups to compare (columns), with weights on. What percentage of voters in the **West** voted **by mail**?",
              unit: "%",
              reading: mail[3],
              explanation: `In the West column, the By mail row shows ${mail[3]}. The base is voters in the West, because only voters have a value on <<vote_method>>.`,
            }),
            choice({
              id: "method-pattern",
              points: 2,
              prompt: "Which statement does this table support?",
              options: [
                "Voting by mail was the most common way to vote in every region",
                right("Most voters in the West voted by mail, but fewer than a third did in each of the other regions"),
                "People in the West were more likely to vote than people in other regions",
                "Most people who voted by mail lived in the South",
              ],
              explanation: `By mail is ${mail[3]} in the West, and ${mail[0]}, ${mail[1]} and ${mail[2]} in the Northeast, Midwest and South. State law is the likely reason: several Western states send a ballot to every registered voter. The table covers
              only voters, so it says nothing about turnout. And the share of mail voters who live in a region would be a row percentage. In the South, voting early in person stood out, at ${early[2]}; in the Northeast, ${electionDay[0]} voted on Election Day.`,
            }),
            written({
              id: "residence-write",
              points: 4,
              prompt: "Make a crosstab of [[voted]] (outcome) by [[residence]] (groups to compare). In three or four sentences, describe the relationship, using at least two percentages, and suggest one reason why it might exist.",
              rubric: `1 point for describing the direction correctly. 1 point for two correct column percentages with the right base. 1 point for the size of the gap in percentage points. 1 point for a plausible reason, such as having to register again after a move, ties to the community, or age and homeownership differing between the groups. Take off a point if the answer claims that the table proves the cause.`,
              sampleAnswer: `The longer people had lived at their address, the more likely they were to vote. Among those who had been there less than a year, ${stays[0]} voted, against ${stays[3]} of those who had been there 5 years or longer, a gap of ${gap(stays[3], stays[0])} percentage points. One possible reason is that people who move usually have to register again. But people who have moved recently also tend to be younger, so age could explain part of the gap.`,
            }),
          ],
        ),
      ],
    };
  },
};
