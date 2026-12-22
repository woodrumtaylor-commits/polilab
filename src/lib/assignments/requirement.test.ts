import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadDatasetFromDir } from "@/lib/data/load-node";
import type { AnalysisSpec } from "@/lib/stats/types";
import { gradeSubmission } from "./grade";
import { describeFilter, describeRequirement, requirementFromSpec } from "./requirement";
import type { AssignmentContent } from "./types";

const mini = loadDatasetFromDir(path.join(__dirname, "../../../tests/fixtures/mini"));
const base = { dataset: "mini", weighted: true } as const;

const specs: AnalysisSpec[] = [
  { ...base, kind: "describe", variable: "party" },
  { ...base, kind: "crosstab", row: "approve", col: "party" },
  { ...base, kind: "crosstab", row: "approve", col: "party", control: "gender", filters: [{ variable: "age", min: 18, max: 29 }] },
  { ...base, kind: "means", outcome: "therm", group: "party" },
  { ...base, kind: "correlation", x: "age", y: "therm" },
  {
    ...base,
    kind: "regression",
    model: "logit",
    outcome: "turnout",
    event: [1],
    predictors: [
      { variable: "age", as: "numeric" },
      { variable: "educ", as: "categorical" },
    ],
  },
];

const content: AssignmentContent = {
  sections: [{ id: "s", title: "S", questions: [{ id: "q", type: "analysis", prompt: "Attach it.", points: 2 }] }],
};

describe("requirementFromSpec", () => {
  it.each(specs)("is satisfied by the analysis it was made from ($kind)", (spec) => {
    for (const options of [{}, { requireWeights: true }, { requireWeights: true, requireFilters: true }]) {
      const requirement = requirementFromSpec(spec, options);
      const result = gradeSubmission(content, { q: { type: "analysis", requirement } }, { q: { type: "analysis", spec } });
      expect(result.score).toBe(2);
    }
  });

  it("only checks weights and filters when asked to", () => {
    const spec = specs[2];
    expect(requirementFromSpec(spec)).toEqual({ kind: "crosstab", variables: { row: "approve", col: "party", control: "gender" } });
    const strict = requirementFromSpec(spec, { requireWeights: true, requireFilters: true });
    expect(strict.weighted).toBe(true);
    expect(strict.filters).toEqual([{ variable: "age", min: 18, max: 29 }]);
  });
});

describe("describeRequirement", () => {
  it("uses labels when the dataset is given and names otherwise", () => {
    const requirement = requirementFromSpec(specs[1]);
    expect(describeRequirement(requirement)).toBe("A crosstab with approve in the rows and party in the columns.");
    const labelled = describeRequirement(requirement, mini);
    expect(labelled).toContain("(approve) in the rows");
    expect(labelled).toContain(mini.variable("party").label);
  });

  it("mentions the model, predictors, control, filters and weights", () => {
    expect(describeRequirement(requirementFromSpec(specs[5]))).toBe("A logistic regression of turnout on age and educ.");
    const strict = describeRequirement(requirementFromSpec(specs[2], { requireWeights: true, requireFilters: true }));
    expect(strict).toBe(
      "A crosstab with approve in the rows and party in the columns, controlling for gender, limited to age: 18 to 29, using survey weights.",
    );
  });

  it("describes category filters with their labels", () => {
    const text = describeFilter({ variable: "party", in: [1, 2] }, mini);
    expect(text).toBe(`${mini.variable("party").label}: ${mini.labelFor("party", 1)} or ${mini.labelFor("party", 2)}`);
  });
});
