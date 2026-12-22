import type { DatasetSummary } from "./types";

/**
 * Datasets shipped with the app (files live in /public/datasets/<id>/: meta.json, data.bin.gz and <id>.csv.gz).
 * `devOnly` datasets are test fixtures: never offer them to instructors or students.
 * To add one: build its package (see data-pipeline/README.md), run `npx tsx scripts/build-dataset-csv.ts <id>`,
 * and list it here.
 */
export const DATASETS: (DatasetSummary & { devOnly?: boolean })[] = [
  {
    id: "cps2024",
    title: "Who votes? Current Population Survey, November 2024 (teaching extract)",
    shortTitle: "CPS 2024",
    description:
      "72,590 adult U.S. citizens from the Census Bureau's survey on the 2024 election: who registered and voted, how, and why not, with demographics, education, income, work and state.",
  },
  {
    id: "states2024",
    title: "The 50 states and DC in the 2024 election",
    shortTitle: "States 2024",
    description:
      "One row per state: official 2024 presidential results, turnout and voting methods, and population, income and education figures.",
  },
  {
    id: "mini",
    title: "Mini synthetic election survey (test fixture)",
    shortTitle: "Mini survey",
    description: "Made-up data for automated tests.",
    devOnly: true,
  },
];

export function datasetSummary(id: string): DatasetSummary | undefined {
  return DATASETS.find((dataset) => dataset.id === id);
}
