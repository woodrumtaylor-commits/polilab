import type { LabDefinition } from "../authoring/compose";
import { gettingStarted } from "./01-getting-started";
import { describingVariables } from "./02-describing-variables";
import { samplesAndWeights } from "./03-samples-and-weights";
import { crosstabs } from "./04-crosstabs";
import { controls } from "./05-controlled-comparisons";
import { chiSquare } from "./06-chi-square";
import { comparingMeans } from "./07-comparing-means";
import { correlation } from "./08-correlation";
import { multipleRegression } from "./09-multiple-regression";
import { logisticRegression } from "./10-logistic-regression";

/** The library, in teaching order. */
export const DEFINITIONS: LabDefinition[] = [
  gettingStarted,
  describingVariables,
  samplesAndWeights,
  crosstabs,
  controls,
  chiSquare,
  comparingMeans,
  correlation,
  multipleRegression,
  logisticRegression,
];
