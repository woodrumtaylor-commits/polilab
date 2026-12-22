import type { DatasetSummary } from "./types";

/**
 * Datasets shipped with the app (files live in /public/datasets/<id>/).
 * `devOnly` datasets are test fixtures: never offer them to instructors or students.
 */
export const DATASETS: (DatasetSummary & { devOnly?: boolean })[] = [
  {
    id: "ces2024",
    title: "Cooperative Election Study 2024 (teaching extract)",
    shortTitle: "CES 2024",
    description:
      "A 60,000-person national survey about the 2024 election: vote choice, party, ideology, issue positions and demographics.",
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
