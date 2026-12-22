import path from "node:path";
import { describe, expect, it } from "vitest";
import { datasetToCsv } from "./csv";
import { loadDatasetFromDir } from "./load-node";

const mini = loadDatasetFromDir(path.join(__dirname, "../../../tests/fixtures/mini"));

describe("Dataset", () => {
  it("decodes columns with NaN for missing values", () => {
    expect(mini.n).toBe(1500);
    const party = mini.column("party");
    expect(party).toHaveLength(1500);
    expect([1, 2, 3]).toContain(party[0]);
    const voteRep = mini.column("vote_rep");
    const missing = voteRep.filter((value) => Number.isNaN(value)).length;
    expect(missing).toBe(1500 - mini.variable("vote_rep").validN);
    expect(missing).toBeGreaterThan(0);
  });

  it("picks the post-election weight when a post-wave variable is involved", () => {
    expect(mini.weightFor(["party", "ideo5"])?.meta.name).toBe("weight_pre");
    expect(mini.weightFor(["party", "vote_rep"])?.meta.name).toBe("weight_post");
  });

  it("round-trips through CSV", () => {
    const lines = datasetToCsv(mini).trimEnd().split("\n");
    expect(lines).toHaveLength(1501);
    expect(lines[0].split(",")).toContain("weight_post");
  });
});
