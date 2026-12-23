/**
 * Controlled comparisons: does a gap between two groups survive when a third variable is held constant?
 *
 * The gap between the same two groups is measured in the whole table and inside each category ("layer") of
 * the control variable. A layer counts only if both groups have at least 30 cases in it.
 *
 *   average  = mean of the layer gaps, weighted by n1 n2 / (n1 + n2)  (Cochran–Mantel–Haenszel weights)
 *   variation = chi-square test that all layer gaps are equal (Cochran's Q)
 *
 * Rules, in order:
 *   1. fewer than two usable layers                                         -> "unclear"
 *   2. Q significant at .05 and the layer gaps span >= max(minimum, 25% of the overall gap) -> "differs"
 *   3. overall gap not distinguishable from zero: "emerges" if the average is, by at least `minimum`
 *      and by more than noise; otherwise "none"
 *   4. the change (average - overall) is no larger than the average's standard error, or the ratio
 *      average / overall is .75 to 1.25                                      -> "holds"
 *   5. ratio > 1.25 "strengthens"; .25-.75 "weakens"; under .25 "disappears" if the average cannot be told
 *      from zero, otherwise "weakens"; below zero and distinguishable from zero "reverses"
 */
import { chiSquareUpperP } from "@/lib/stats/distributions";
import { ALPHA } from "./chance";
import { SMALL_GROUP } from "./cautions";
import type { Names } from "./names";
import { list, sentences, shortList } from "./text";

export interface LayerGap {
  /** The layer as a group of people: "women". */
  label: string;
  /** Same sign convention as the overall gap (positive = same direction). */
  gap: number;
  se: number;
  n1: number;
  n2: number;
}

export interface GapInput {
  /** Overall gap, oriented to be positive. */
  overall: number;
  overallSe: number;
  layers: LayerGap[];
  /** Smallest difference between layers worth talking about (5 points, or 0.1 standard deviations). */
  minimum: number;
}

export type Pattern = "unclear" | "differs" | "none" | "emerges" | "holds" | "strengthens" | "weakens" | "disappears" | "reverses";

export interface ControlReading {
  pattern: Pattern;
  /** Average gap across usable layers. */
  average: number;
  averageSe: number;
  usable: LayerGap[];
  tooSmall: LayerGap[];
  /** Usable layers with the largest and smallest gap. */
  widest?: LayerGap;
  narrowest?: LayerGap;
  /** Two layers with clear gaps in opposite directions. */
  opposite: boolean;
}

const Z = 1.96;
const clear = (gap: number, se: number) => Math.abs(gap) > Z * se;

export function classifyControl({ overall, overallSe, layers, minimum }: GapInput): ControlReading {
  const isUsable = (layer: LayerGap) => layer.n1 >= SMALL_GROUP && layer.n2 >= SMALL_GROUP && Number.isFinite(layer.gap) && Number.isFinite(layer.se);
  const usable = layers.filter(isUsable);
  const reading: ControlReading = {
    pattern: "unclear",
    average: overall,
    averageSe: overallSe,
    usable,
    tooSmall: layers.filter((layer) => !isUsable(layer)),
    opposite: false,
  };
  if (usable.length < 2) return reading;

  const share = usable.map(({ n1, n2 }) => (n1 * n2) / (n1 + n2));
  const total = share.reduce((a, b) => a + b, 0);
  const average = usable.reduce((sum, layer, i) => sum + (share[i] * layer.gap) / total, 0);
  const averageSe = Math.sqrt(usable.reduce((sum, layer, i) => sum + ((share[i] * layer.se) / total) ** 2, 0));
  const sorted = [...usable].sort((a, b) => b.gap - a.gap);
  const widest = sorted[0];
  const narrowest = sorted[sorted.length - 1];
  Object.assign(reading, { average, averageSe, widest, narrowest });

  // Cochran's Q, on precision weights. A zero standard error (everyone gave one answer) gets a tiny floor.
  const floor = Math.max(1e-9, 0.1 * averageSe);
  const precision = usable.map(({ se }) => 1 / Math.max(se, floor) ** 2);
  const centre = usable.reduce((sum, layer, i) => sum + precision[i] * layer.gap, 0) / precision.reduce((a, b) => a + b, 0);
  const q = usable.reduce((sum, layer, i) => sum + precision[i] * (layer.gap - centre) ** 2, 0);
  const varies = chiSquareUpperP(q, usable.length - 1) < ALPHA;
  if (varies && widest.gap - narrowest.gap >= Math.max(minimum, 0.25 * Math.abs(overall))) {
    reading.pattern = "differs";
    reading.opposite = widest.gap > 0 && clear(widest.gap, widest.se) && narrowest.gap < 0 && clear(narrowest.gap, narrowest.se);
    return reading;
  }

  const averageClear = clear(average, averageSe);
  const moved = Math.abs(average - overall) > averageSe;
  if (!clear(overall, overallSe)) {
    reading.pattern = averageClear && moved && Math.abs(average) >= minimum ? "emerges" : "none";
    return reading;
  }
  const ratio = average / overall;
  if (!moved || (ratio >= 0.75 && ratio <= 1.25)) reading.pattern = "holds";
  else if (ratio > 1.25) reading.pattern = "strengthens";
  else if (ratio < 0 && averageClear) reading.pattern = "reverses";
  else if (ratio < 0.25 && !averageClear) reading.pattern = "disappears";
  else reading.pattern = "weakens";
  return reading;
}

interface ControlWords {
  /** "The gap between Democrats and Republicans in the share who voted". */
  gapName: string;
  /** The two groups; `first` is ahead overall. */
  first: string;
  second: string;
  /** The control variable's name. */
  control: string;
  /** The independent variable's name. */
  cause: string;
  /** Writes an absolute gap with its unit. */
  size(gap: number): string;
}

export function controlHeadline(reading: ControlReading, overall: number, words: ControlWords, unit: string): string {
  const { gapName, control, size, first, second } = words;
  const { average, widest, narrowest } = reading;
  const whole = size(overall);
  const inside = size(average) === size(0) ? "almost none" : size(average);
  // By size, for "it is 40 points among X but 10 among Y", even when the overall direction is reversed throughout.
  const [biggest, smallest] = widest && narrowest && Math.abs(narrowest.gap) > Math.abs(widest.gap) ? [narrowest, widest] : [widest!, narrowest!];
  const describe = ({ gap }: LayerGap) => (gap < 0 ? `${size(gap)} in the other direction` : size(gap));
  switch (reading.pattern) {
    case "unclear":
      return `${gapName} is ${whole} overall, but too few categories of ${control} have enough ${unit} in both groups to say whether it holds within them.`;
    case "differs":
      return reading.opposite
        ? `${gapName} changes direction across ${control}: ${first} are higher by ${size(widest!.gap)} among ${widest!.label}, but ${second} are higher by ${size(narrowest!.gap)} among ${narrowest!.label}.`
        : `${gapName} depends on ${control}: it is ${describe(biggest)} among ${biggest.label} but ${describe(smallest)} among ${smallest.label}.`;
    case "none":
      return `${gapName} is too small to tell from chance, both overall (${whole}) and on average when ${control} is held constant (${inside}).`;
    case "emerges":
      return `${gapName} is not clear overall (${whole}), but when ${control} is held constant ${average < 0 ? second : first} are higher by ${inside} on average.`;
    case "holds":
      return `${gapName} stays about the same when ${control} is held constant: ${whole} overall and ${inside} on average within its categories.`;
    case "strengthens":
      return `${gapName} grows when ${control} is held constant: from ${whole} overall to ${inside} on average within its categories.`;
    case "weakens":
      return `${gapName} shrinks but does not disappear when ${control} is held constant: from ${whole} overall to ${inside} on average within its categories.`;
    case "disappears":
      return `${gapName} largely disappears when ${control} is held constant: ${whole} overall, but ${average < 0 ? `${inside} in the other direction` : inside} on average within its categories.`;
    case "reverses":
      return `${gapName} reverses when ${control} is held constant: ${first} are higher by ${whole} overall, but ${second} are higher by ${inside} on average within its categories.`;
  }
}

/** The gap inside each layer, in words. */
export function layerSentence(reading: ControlReading, words: ControlWords, names: Names): string {
  const { control, first, second, size } = words;
  const { usable, tooSmall, widest, narrowest, average, averageSe } = reading;
  const level = (gap: number) => size(gap) === size(0);
  const higher = (who: string, layers: LayerGap[]) => layers.length > 0 && `${who} are higher by ${list(layers.map(({ gap, label }) => `${size(gap)} among ${label}`))}`;
  const inWords = ({ gap, label }: LayerGap) => `${size(gap)}${gap < 0 ? " in the other direction" : ""} among ${label}`;
  const intro = `Holding ${control} constant means comparing ${first} with ${second} only among ${names.unit.many} in the same category of ${control}.`;
  if (usable.length === 0) return intro;
  const gaps =
    usable.length <= 6
      ? `Within those categories, ${[
          higher(first, usable.filter(({ gap }) => gap > 0 && !level(gap))),
          higher(second, usable.filter(({ gap }) => gap < 0 && !level(gap))),
          usable.some(({ gap }) => level(gap)) && `the two groups are level among ${list(usable.filter(({ gap }) => level(gap)).map(({ label }) => label))}`,
        ]
          .filter(Boolean).join(", but ")}.`
      : `Across ${usable.length} categories, the gap runs from ${inWords(narrowest!)} to ${inWords(widest!)}.`;
  const skipped =
    tooSmall.length > 0 &&
    `The gap among ${shortList(tooSmall.map(({ label }) => label))} is set aside, because at least one side of the comparison has fewer than ${SMALL_GROUP} ${names.unit.many} there.`;
  const typical =
    usable.length >= 2 &&
    reading.pattern !== "differs" &&
    `Averaged across ${usable.length === 2 ? "both" : "these categories"}, ${level(average) ? "the two groups are level" : `${average < 0 ? second : first} are higher by ${size(average)}`}, give or take about ${size(Z * averageSe)}.`;
  return sentences(intro, gaps, typical, skipped);
}

/** What the pattern means, introducing the vocabulary of controlled comparison. */
export function controlMeaning(reading: ControlReading, words: ControlWords): string {
  const { control, cause } = words;
  switch (reading.pattern) {
    case "unclear":
      return `At least two categories of ${control} with ${SMALL_GROUP} or more in each group are needed to judge whether the relationship holds. Combining categories of ${control} may help.`;
    case "differs":
      return `When the size or direction of a relationship depends on the category of a third variable, researchers call it an **interaction**. The differences between categories here are larger than chance would usually produce, so report the relationship separately for each category of ${control} instead of giving one overall number.`;
    case "none":
      return `Holding ${control} constant does not reveal a relationship that the overall table was hiding.`;
    case "emerges":
      return `So holding ${control} constant brings out a relationship that the overall comparison was hiding. This can happen when ${control} is related to both variables in ways that offset the gap in the overall table. Researchers say that ${control} was suppressing the relationship.`;
    case "holds":
      return `So differences in ${control} do not appear to explain the original relationship. If it had vanished, that would have suggested that ${control} was behind it.`;
    case "strengthens":
      return `So ${control} does not explain the relationship away. It was partly hiding it: the gap is larger once like is compared with like.`;
    case "weakens":
      return `So ${control} appears to account for part of the original relationship, but not all of it. A gap remains even when like is compared with like.`;
    case "disappears":
      return `So ${control} appears to account for most of the original relationship. If ${control} comes before ${cause} and shapes both variables, the original relationship is called **spurious**. If ${control} is instead a step between the two, it helps explain how they are connected. The table alone cannot tell you which.`;
    case "reverses":
      return `So the overall comparison is misleading: the groups are spread differently across the categories of ${control}, and that hides the pattern inside them. This reversal is known as Simpson's paradox.`;
  }
}
