import { analysis, choice, numeric, right, section, written, type LabDefinition } from "../authoring/compose";
import { above, gap, need } from "../authoring/reading";

export const controls: LabDefinition = {
  id: "lab-05-controlled-comparisons",
  dataset: "cps2024",
  build({ crosstab }) {
    const metroGap = (table: { pct: ReturnType<typeof crosstab>["pct"] }) => gap(table.pct("Voted", "Metropolitan"), table.pct("Voted", "Nonmetropolitan"));
    const metro = crosstab("voted", "metro");
    const metroByCollege = crosstab("voted", "metro", { control: "college" });
    const metroOverall = metroGap(metro);
    const metroNo = metroGap(metroByCollege.layer("No"));
    const metroYes = metroGap(metroByCollege.layer("Yes"));
    need(metroOverall.exact > 3 && metro.p < 0.001, "The metropolitan gap is too small to be worth explaining.");
    need(Math.abs(metroNo.exact) < 1 && Math.abs(metroYes.exact) < 0.3, "The metropolitan gap no longer disappears.");
    const degrees = crosstab("college", "metro");
    const [degreeMetro, degreeOther] = [degrees.pct("Yes", "Metropolitan"), degrees.pct("Yes", "Nonmetropolitan")];
    above(degreeMetro, degreeOther, 8);

    const homeGap = (table: { pct: ReturnType<typeof crosstab>["pct"] }) => gap(table.pct("Voted", "Owned"), table.pct("Voted", "Rented or rent-free"));
    const home = crosstab("voted", "own_home", { control: "residence" });
    const homeOverall = homeGap(home);
    const stays = ["Less than 1 year", "1-2 years", "3-4 years", "5 years or longer"].map((time) => homeGap(home.layer(time)));
    need(stays.every((value) => value.exact > 13 && value.exact < 20), "The homeownership gap is no longer similar at every length of residence.");

    const degreeGap = (group: string) => gap(byAge.layer(group).pct("Voted", "Yes"), byAge.layer(group).pct("Voted", "No"));
    const byAge = crosstab("voted", "college", { control: "age4" });
    const groups = ["18-29", "30-44", "45-64", "65 or older"].map(degreeGap);
    above(groups[0], groups[3], 10);
    groups.slice(1).forEach((value, i) => need(groups[i].exact > value.exact + 1, "The degree gap no longer shrinks with age."));
    const youngOf = (answer: string) => byAge.layer("18-29").pct("Voted", answer);
    const oldOf = (answer: string) => byAge.layer("65 or older").pct("Voted", answer);

    return {
      title: "Controlled comparisons",
      summary: "Hold a third variable constant and see whether a difference in turnout disappears, stays the same or changes from group to group.",
      objectives: [
        "Explain why a difference between two groups can come from a third variable",
        "Make a controlled comparison and read each part of it",
        "Recognize spurious, additive and interaction patterns",
        "Say what a control variable can and cannot show about causes",
      ],
      topics: ["control variables", "spurious relationships", "additive relationships", "interactions"],
      estimatedMinutes: 55,
      description: "Groups that differ in one way usually differ in others too. This lab shows how to compare like with like, and the three patterns you are most likely to find.",
      sections: [
        section(
          "spurious",
          "When a difference disappears",
          `Suppose people in cities vote more than people elsewhere. Is it something about living in a city? Perhaps city residents just differ in another way that matters for voting. To check, hold that other variable constant: compare
          city residents with others **who are alike on it**. The variable you hold constant is the **control variable**.

          In the Crosstab tab, a control variable gives you one table for each of its categories. Work out the gap in each table and compare it with the original gap. If the gap nearly disappears, the control variable accounts for it. When the
          control comes first and shapes both of the other variables, the original relationship is called **spurious**. Leave weights on in this lab.`,
          [
            analysis({
              id: "metro-run",
              points: 2,
              prompt: "Make a crosstab with [[voted]] as the outcome (rows) and [[metro]] as the groups to compare (columns), with no control variable yet. Attach it.",
              spec: metro.spec,
              explanation: "<<voted>> goes in Outcome, and <<metro>> goes in Groups to compare.",
            }),
            numeric({
              id: "metro-gap",
              points: 1,
              prompt: "In your table of [[voted]] by [[metro]], with weights on, how many percentage points higher was turnout in **metropolitan** areas than in **nonmetropolitan** areas?",
              unit: "percentage points",
              reading: metroOverall,
              explanation: `${metro.pct("Voted", "Metropolitan")} − ${metro.pct("Voted", "Nonmetropolitan")} = ${metroOverall} percentage points. This is the original gap, before any control.`,
            }),
            analysis({
              id: "metro-control-run",
              points: 3,
              prompt: "People with a college degree vote more, and more of them live in metropolitan areas. Keep [[voted]] as the outcome (rows) and [[metro]] as the groups to compare (columns), and add [[college]] as the **control variable**. Attach the result.",
              spec: metroByCollege.spec,
              explanation: "<<college>> goes in Control variable. It is what you hold constant. <<metro>> stays in Groups to compare, because its effect is what you want to test.",
            }),
            numeric({
              id: "metro-control-gap",
              points: 2,
              prompt: "In that table of [[voted]] by [[metro]], controlling for [[college]], look only at people **without** a bachelor's degree (No). How many percentage points higher was turnout in metropolitan areas?",
              unit: "percentage points",
              reading: metroNo,
              explanation: `Among people without a degree, ${metroByCollege.layer("No").pct("Voted", "Metropolitan")} voted in metropolitan areas and ${metroByCollege.layer("No").pct("Voted", "Nonmetropolitan")} elsewhere: a gap of only ${metroNo}. Among people with a degree, the two kinds of area differ by even less.`,
            }),
            choice({
              id: "metro-meaning",
              points: 3,
              prompt: "What does the controlled comparison show?",
              options: [
                "Living in a metropolitan area makes people vote more, whatever their education",
                "Education has nothing to do with voting",
                "The original table was wrong",
                right("The gap between areas mostly reflects a difference in education: people with the same education voted at about the same rate in both"),
              ],
              explanation: `The gap falls from ${metroOverall} points to ${metroNo} among people without a degree, and to almost nothing among people with one. In metropolitan areas ${degreeMetro} of adult citizens have a degree, against ${degreeOther} elsewhere, and that is where the original gap came from. The original table was
              not wrong: turnout really is higher in metropolitan areas. What was wrong is the idea that the place itself explains it.`,
            }),
          ],
        ),
        section(
          "additive",
          "When a difference stays",
          `Often the gap hardly changes. Then the control variable does not account for it, and the two variables each make their own difference. This pattern is called **additive**, because you can add one difference to the other.

          Homeowners vote more than renters. One explanation is that owners stay put, while renters move often and have to register again. If that were the whole story, the gap should disappear among people who have lived at their address for
          the same time.`,
          [
            analysis({
              id: "home-run",
              points: 2,
              prompt: "Test this explanation. Use [[voted]] as the outcome (rows), [[own_home]] as the groups to compare (columns) and [[residence]] as the control variable. Attach the result.",
              spec: home.spec,
              explanation: "The gap between owners and renters is what you want to explain, so <<own_home>> goes in Groups to compare. The time at the address is the possible explanation, so <<residence>> is the control variable.",
            }),
            numeric({
              id: "home-gap",
              points: 2,
              prompt: "In that table of [[voted]] by [[own_home]], controlling for [[residence]], look only at people who had lived at their address for **5 years or longer**. How many percentage points higher was turnout among people in owned homes?",
              unit: "percentage points",
              reading: stays[3],
              explanation: `Among people who had stayed 5 years or longer, ${home.layer("5 years or longer").pct("Voted", "Owned")} in owned homes voted, against ${home.layer("5 years or longer").pct("Voted", "Rented or rent-free")} in rented homes: a gap of ${stays[3]} points.`,
            }),
            choice({
              id: "home-meaning",
              points: 3,
              prompt: "Compare the gap between owners and renters in all four tables. What do you conclude?",
              options: [
                right("Owners vote more than renters whether they moved recently or long ago, so time at the address does not explain the gap"),
                "The gap disappears once time at the address is held constant, so it is spurious",
                "Owners vote more than renters only if they have lived at their address for a long time",
                "Buying a home would cause a renter to vote",
              ],
              explanation: `The gaps are ${stays[0]}, ${stays[1]}, ${stays[2]} and ${stays[3]} points, compared with ${homeOverall} overall. They are slightly smaller but do not go away, so this is close to the additive pattern. That does not prove that owning a home
              causes voting: owners also tend to be older and to have higher incomes, and this table does not hold those constant.`,
            }),
          ],
        ),
        section(
          "interaction",
          "When it depends",
          `Sometimes the gap is large in one category of the control variable and small in another. This is an **interaction**: the effect of one variable depends on the value of the other. Then one overall number hides the most interesting part, and you should report
          the gap for each group.`,
          [
            numeric({
              id: "degree-young",
              points: 2,
              prompt: "Make a crosstab with [[voted]] as the outcome (rows), [[college]] as the groups to compare (columns) and [[age4]] as the control variable, with weights on. Among **18 to 29 year olds**, how many percentage points higher was turnout for people **with** a bachelor's degree?",
              unit: "percentage points",
              reading: groups[0],
              explanation: `In the 18-29 table, ${youngOf("Yes")} of people with a degree voted, against ${youngOf("No")} without one: a gap of ${groups[0]} points.`,
            }),
            numeric({
              id: "degree-old",
              points: 2,
              prompt: "In the same table of [[voted]] by [[college]], controlling for [[age4]], what is that gap among people **65 or older**?",
              unit: "percentage points",
              reading: groups[3],
              explanation: `In the 65 or older table, the figures are ${oldOf("Yes")} and ${oldOf("No")}: a gap of ${groups[3]} points, about half of the gap among the youngest.`,
            }),
            choice({
              id: "degree-pattern",
              points: 2,
              prompt: "Which description fits all four tables?",
              options: [
                "Spurious: the gap between people with and without a degree disappears within age groups",
                right("Interaction: the gap is there at every age, but it is much larger among the young"),
                "Additive: the gap is about the same at every age",
                "Interaction: people without a degree vote more in some age groups",
              ],
              explanation: `The gap goes from ${groups[0]} points at 18 to 29 to ${groups[1]}, ${groups[2]} and ${groups[3]} in the older groups. People with a degree always vote more, but how much more depends on age. An interaction does not need the direction to change:
              a clear change in size is enough.`,
            }),
            written({
              id: "degree-write",
              points: 4,
              prompt: "In three or four sentences, explain to someone who has not taken this course how the link between a college degree and voting differs between younger and older people. Use numbers from the tables, and suggest one possible reason.",
              rubric: `2 points for the correct gaps, or the correct percentages, for a younger and an older group. 1 point for saying clearly that the size of the gap depends on age. 1 point for a plausible reason, presented as a possibility. Good reasons: voting becomes a habit with age, or older people without a degree have had more chances to register and to be contacted by campaigns.`,
              sampleAnswer: `Having a degree goes with voting at every age, but much more so among the young. Of 18 to 29 year olds, ${youngOf("Yes")} with a degree voted, compared with ${youngOf("No")} without one, a gap of ${groups[0]} points. Among people 65 or older the gap was only ${groups[3]} points (${oldOf("Yes")} and ${oldOf("No")}). One possible reason is that voting becomes a habit over many elections, so older people vote at high rates with or without a degree.`,
            }),
          ],
        ),
      ],
    };
  },
};
