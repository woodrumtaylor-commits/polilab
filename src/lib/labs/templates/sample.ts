import type { LabTemplate } from "@/lib/assignments/types";

/**
 * A tiny lab on the synthetic "mini" dataset, one question of each type.
 * It exists so the assignment and grading code can be developed and tested before the real
 * lab library is written. It is not part of the library shown to instructors.
 */
export const sampleLab: LabTemplate = {
  id: "sample-orientation",
  order: 0,
  title: "Sample lab: finding your way around",
  summary: "A four-question warm-up used for testing.",
  objectives: ["Open a dataset", "Run a crosstab", "Read a column percentage"],
  topics: ["Orientation"],
  estimatedMinutes: 10,
  dataset: "mini",
  description: "A short warm-up. Use the workspace on the right to answer each question.",
  content: {
    sections: [
      {
        id: "s1",
        title: "Getting oriented",
        body: "Every row in a survey dataset is one **respondent**. Every column is a **variable**.",
        questions: [
          {
            id: "q1",
            type: "numeric",
            prompt: "How many respondents are in this dataset?",
            points: 1,
            decimals: 0,
          },
          {
            id: "q2",
            type: "choice",
            prompt: "What is the level of measurement of the variable `party`?",
            points: 1,
            options: [
              { id: "a", text: "Nominal" },
              { id: "b", text: "Ordinal" },
              { id: "c", text: "Interval" },
            ],
          },
          {
            id: "q3",
            type: "analysis",
            prompt: "Run a crosstab with presidential approval (`approve`) in the rows and party (`party`) in the columns, and attach it.",
            points: 2,
          },
          {
            id: "q4",
            type: "text",
            prompt: "In one or two sentences, describe how approval differs between Democrats and Republicans.",
            points: 2,
          },
        ],
      },
    ],
  },
  keys: {
    q1: { type: "numeric", value: 1500, tolerance: 0, explanation: "The dataset has 1,500 rows." },
    q2: { type: "choice", optionId: "a", explanation: "Party categories have no built-in order, so the variable is nominal." },
    q3: {
      type: "analysis",
      requirement: { kind: "crosstab", variables: { row: "approve", col: "party" } },
      explanation: "The dependent variable (approval) goes in the rows and the independent variable (party) in the columns.",
    },
    q4: {
      type: "text",
      rubric: "Compares column percentages across the two parties and states the direction of the difference.",
      sampleAnswer: "Democrats are far more likely than Republicans to approve; most Republicans disapprove.",
    },
  },
};
