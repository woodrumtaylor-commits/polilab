import { analysis, choice, numeric, right, section, written, type LabDefinition } from "../authoring/compose";
import { above, need } from "../authoring/reading";

export const gettingStarted: LabDefinition = {
  id: "lab-01-getting-started",
  dataset: "cps2024",
  build({ dataset, describe }) {
    const answers = describe("vote_answer");
    const method = describe("vote_method");
    const [mail, early, electionDay] = ["By mail", "In person before Election Day", "In person on Election Day"].map(method.pct);
    above(electionDay, early, 5);
    need(mail.exact > 27 && mail.exact < 33, `"About 3 in 10" no longer describes ${mail}.`);
    need(dataset.variable("region").level === "nominal" && dataset.variable("residence").level === "ordinal" && dataset.variable("age").level === "interval", "Levels of measurement changed.");

    return {
      title: "Getting started: variables, codebooks and a first table",
      summary: "Find out who is in a real election survey, how its questions were turned into variables, and how people cast their ballots.",
      objectives: [
        "Tell apart cases, variables and values in a dataset",
        "Use a codebook to find out who was asked a question and what the answers mean",
        "Identify nominal, ordinal and interval variables",
        "Read a frequency table and say which group its percentages describe",
      ],
      topics: ["cases and variables", "codebooks", "levels of measurement", "frequency tables"],
      estimatedMinutes: 40,
      description:
        "You will use the Current Population Survey, the government survey behind most published figures on who votes in the United States. No statistics background is needed.",
      sections: [
        section(
          "cases",
          "Cases, variables and values",
          `A dataset is a grid. Each row is a **case**: one of the things being studied. Each column is a **variable**: a
          characteristic that can differ from case to case. What a case has on a variable is its **value**.

          This lab uses the November 2024 Current Population Survey (CPS). Right after each national election, the Census Bureau
          asks thousands of households whether each adult citizen in the home voted. Here, each row is one adult citizen. For example,
          [[region]] is a variable, and "Midwest" is one of its values.`,
          [
            numeric({
              id: "cases-total",
              points: 2,
              prompt: `In the **Describe** tab, choose [[vote_answer]]. Every person in the dataset is in one row of this table, even those who
              gave no answer. How many people are in the dataset? Read the total of the N column.`,
              unit: "people",
              reading: answers.total(),
              explanation: `The dataset has ${answers.total()} cases, one for each adult citizen. N always means the number of cases. The percentages in the
              table add up to 100%, which is why the total row shows 100% beside this count.`,
            }),
            choice({
              id: "cases-variable",
              points: 2,
              prompt: "Which of these is a **variable** in this dataset?",
              options: ["A 34-year-old woman who lives in Ohio", "Naturalized citizen", right("Marital status"), `The ${answers.total()} adult citizens`],
              explanation: `Marital status is a characteristic that differs from person to person, so it is a variable (<<marital>>). The woman in Ohio is a case.
              "Naturalized citizen" is easy to mistake for a variable, but it is one value of the variable <<naturalized>>. All the people together are the sample.`,
            }),
            choice({
              id: "cases-finding",
              points: 1,
              prompt: "A researcher wants to compare the turnout of the 50 states, using a table with one row per state. What are the cases in that table?",
              options: [right("States"), "Voters", "Turnout percentages", "Elections"],
              explanation: `The cases are whatever each row stands for, so here they are states. Turnout would be a variable: a characteristic of each state. Always
              ask what one row is, because your conclusions are about those things. You will use a dataset of states in a later lab.`,
            }),
          ],
        ),
        section(
          "codebook",
          "Reading the codebook",
          `A **codebook** records what each variable means: the question that was asked, who was asked it, and what each answer stands for. In PoliLab,
          open a variable's card in the list of variables to see its codebook entry. Checking it first saves you from describing something the
          variable does not measure.

          Some people have no value on a variable. They are called **missing**. Sometimes they refused to answer, and sometimes the question did not
          apply to them.`,
          [
            choice({
              id: "codebook-missing",
              points: 2,
              prompt: `Open the codebook entry for [[vote_method]]. It has a value for ${method.total()} of the ${answers.total()} people. What is the main reason the others are missing?`,
              options: [
                "They refused to say how they voted",
                right("The question applies only to people who voted"),
                "They voted by mail, and mail ballots are counted separately",
                "The Census Bureau asks this question only in some states",
              ],
              explanation: `The entry says "Voters only". People who did not vote, or gave no answer about voting, have no way of voting to report, so they are missing. A few
              voters did not say how or when they voted, but they are a small part. It is a common mistake to assume that every missing value is a refusal.`,
            }),
            choice({
              id: "codebook-home",
              points: 2,
              prompt: `Open the codebook entry for [[own_home]] and read its note. A 19-year-old lives with her parents, who own their house. Which value does she have?`,
              options: ["Missing, because the question is only for homeowners", "Rented or rent-free, because she does not own the house", "Rented or rent-free, because she pays no rent", right("Owned, because someone in the household owns the home")],
              explanation: `The note says that owned means "owned or being bought by someone in the household, not necessarily this person". So she is coded Owned. The short label alone
              can mislead you: this variable describes the home, not who holds the deed.`,
            }),
          ],
        ),
        section(
          "levels",
          "Levels of measurement",
          `Variables carry different amounts of information, called their **level of measurement**.

          - **Nominal**: categories with no natural order, such as religion.
          - **Ordinal**: categories with an order, but no fixed distance between them, such as "agree, neutral, disagree".
          - **Interval**: numbers with equal steps, so differences have a clear meaning, such as temperature.

          The level decides which statistics make sense. To find it, ask first whether the values can be put in order, and then whether the steps
          between them are equal.`,
          [
            choice({
              id: "levels-region",
              points: 2,
              prompt: `The dataset stores [[region]] as numbers: 1 for Northeast, 2 for Midwest, 3 for South and 4 for West. What is its level of measurement?`,
              options: ["Interval, because the values are stored as numbers", "Ordinal, because the numbers run from 1 to 4", right("Nominal, because the numbers only stand for names"), "Interval, because regions differ in size"],
              explanation: `Region is nominal. The numbers are codes, and any other numbering would do just as well: the West is not "more" region than the South. Look at what the values mean, not at how they are stored.`,
            }),
            choice({
              id: "levels-residence",
              points: 2,
              prompt: `Look at the values of [[residence]]. What is its level of measurement?`,
              options: [right("Ordinal: the categories have an order, but the steps between them are not equal"), "Nominal: the values are categories, not numbers", "Interval: time is measured in years", "Nominal: people move at different times"],
              explanation: `The categories run from less than 1 year to 5 years or longer, so they have an order. But they cover different spans, and the last one has no upper limit, so the steps are not equal. That makes it
              ordinal. Time in exact years would be interval, but this variable has only four groups.`,
            }),
            choice({
              id: "levels-interval",
              points: 2,
              prompt: "Which of these variables is measured at the **interval** level?",
              options: ["[[age4]]", "[[educ]]", "[[state]]", right("[[age]]")],
              explanation: `Age in years has equal steps: the difference between 20 and 30 is the same as between 60 and 70. Putting people into four age groups (<<age4>>) throws that information away
              and leaves an ordinal variable. Education is ordinal, and state is nominal.`,
            }),
          ],
        ),
        section(
          "table",
          "Your first frequency table",
          `A **frequency table** lists each value of a variable with the number and percentage of cases that have it. Before you quote a percentage, ask: **percentage of whom?**
          The group that adds up to 100% is called the **base**. Here the base is the people who have a value on the variable, not always everyone in the survey.

          Leave **Use survey weights** switched on. Weights make the sample match the population better, and a later lab explains how.`,
          [
            analysis({
              id: "table-run",
              points: 3,
              prompt: "Make a frequency table of [[vote_method]] in the **Describe** tab, and attach it as your answer.",
              spec: method.spec,
              explanation: `Choose the Describe tab and put <<vote_method>> in the Variable box. Describe is the tab for looking at one variable at a time.`,
            }),
            numeric({
              id: "table-mail",
              points: 2,
              prompt: "In your table of [[vote_method]], with weights on, what percentage is in the category **By mail**?",
              unit: "%",
              reading: mail,
              explanation: `Read across the By mail row to the Percent column: ${mail}. The N column shows how many people that is in the sample. Those two columns are easy to mix up.`,
            }),
            choice({
              id: "table-base",
              points: 3,
              prompt: "Which sentence describes that percentage correctly?",
              options: [
                "About 3 in 10 adult citizens voted by mail.",
                right("About 3 in 10 people who voted, and said how, voted by mail."),
                "About 3 in 10 mail ballots were counted.",
                "About 3 in 10 registered voters asked for a mail ballot.",
              ],
              explanation: `The base is people who voted and reported how, so the percentage describes them. It would be lower as a share of all adult citizens, because many of them did not vote. Leaving out or
              changing the base is one of the most common errors in reports about surveys.`,
            }),
            written({
              id: "table-write",
              points: 4,
              prompt: `In two or three sentences, describe how Americans cast their ballots in November 2024. Give the percentage for each of the three ways of voting in your table of [[vote_method]], and make clear whom the percentages describe.`,
              rubric: `1 point for each correct percentage (3 in all), and 1 point for naming the base: people who voted, not all adults or all citizens. Accept rounding to whole percentages.`,
              sampleAnswer: `Among people who said they voted in November 2024, ${electionDay} voted in person on Election Day, ${early} voted in person before Election Day, and ${mail} voted by mail. Election Day voting was the most common of the three, but most voters used one of the other two ways.`,
            }),
          ],
        ),
      ],
    };
  },
};
