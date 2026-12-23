import type { Dataset } from "@/lib/data/dataset";
import type { CrosstabResult, CrosstabTable } from "@/lib/stats/types";
import { engineCautions, groupCausation, practicalCaution, sampleCautions, SMALL_GROUP, smallGroupCaution } from "./cautions";
import { explainChance, isSignificant } from "./chance";
import { conventionalPair, isOrdered, largeEnough, missesTheStory, trendOf, trendSentence } from "./compare";
import { classifyControl, controlHeadline, controlMeaning, layerSentence, type LayerGap } from "./control";
import { makeNames, type Names } from "./names";
import { isSlight, relationship, size01, strengthOfV } from "./strength";
import { bold, countWord, list, percent, percentPair, points, quoted, roundPoints, sentences } from "./text";
import type { Interpretation } from "./types";

/**
 * A wider gap elsewhere in the table replaces the conventional pair if it is this much larger in points (and over
 * 1.5 times as large), or if the table is significant and the conventional gap is within its own margin of error.
 */
const NOTABLE_POINTS = 5;

/** The comparison a reading is built around: one outcome category, two groups. */
export interface Feature {
  row: number;
  /** The group with the higher (or equal) percentage. */
  high: number;
  low: number;
  /** Percentage-point gap, never negative. */
  gap: number;
}

/** Picks the outcome category and the pair of groups to feature. Null when there is nothing to compare. */
export function chooseFeature(result: Pick<CrosstabResult, "col" | "sample">, table: CrosstabTable): Feature | null {
  const { colCats, rowCats, colPercent } = table;
  if (colCats.length < 2 || rowCats.length < 2) return null;
  const sizes = table.colTotals.map(({ n }) => n);

  // Two outcome categories have mirror-image gaps: feature code 1 of a 0/1 variable, otherwise the first.
  const zeroOne = rowCats.length === 2 && rowCats[0].code === 0 && rowCats[1].code === 1;
  const rows = rowCats.length === 2 ? [zeroOne ? 1 : 0] : rowCats.map((_, r) => r);
  const best = (pairs: [number, number][]): Feature => {
    let found: Feature | null = null;
    for (const row of rows) {
      for (const [i, j] of pairs) {
        const difference = colPercent[row][i] - colPercent[row][j];
        const gap = Math.abs(difference);
        if (!found || gap > found.gap + 1e-9) found = { row, high: difference >= 0 ? i : j, low: difference >= 0 ? j : i, gap };
      }
    }
    return found!;
  };

  const candidates = largeEnough(sizes);
  const allPairs = candidates.flatMap((i, a) => candidates.slice(a + 1).map((j): [number, number] => [i, j]));
  const widest = best(allPairs);
  const usual = conventionalPair(colCats, sizes, result.col);
  if (!usual) return widest;
  const featured = best([usual]);
  const isClear = (feature: Feature) => feature.gap > 1.96 * featureSe(table, feature, efficiencyOf(result.sample));
  const hidden = missesTheStory(featured.gap, widest.gap, NOTABLE_POINTS) || (!isClear(featured) && isClear(widest) && isSignificant(table.test?.p));
  return hidden ? widest : featured;
}

const adverb = (gap: number) => (gap >= 40 ? "far more" : gap >= 20 ? "much more" : gap >= 10 ? "more" : gap >= 5 ? "somewhat more" : "slightly more");

export function interpretCrosstab(result: CrosstabResult, dataset: Dataset): Interpretation {
  const refs = [result.row, result.col, ...(result.control ? [result.control] : [])];
  const names = makeNames(result, dataset, refs);
  const { table } = result;
  const y = names.variable(result.row);
  const x = names.variable(result.col);
  const feature = chooseFeature(result, table);
  const closing = sampleCautions(result, dataset, names);

  if (!feature) {
    const single = table.colCats.length < 2 ? { name: x, category: table.colCats[0] } : { name: y, category: table.rowCats[0] };
    return {
      headline: `There is nothing to compare: everyone in this analysis is in the same category of ${single.name}${single.category ? `, ${quoted(single.category.label)}` : ""}.`,
      details: [`A crosstab needs at least two categories of each variable. Check the filters, or choose a different variable.`],
      cautions: [...engineCautions(result, names), ...closing],
    };
  }

  const outcome = table.rowCats[feature.row];
  const groupHigh = names.group(table.colCats[feature.high], result.col);
  const groupLow = names.group(table.colCats[feature.low], result.col);
  const high = table.colPercent[feature.row][feature.high];
  const low = table.colPercent[feature.row][feature.low];
  const pair = percentPair(high, low);
  const did = names.did(outcome, result.row);
  const significant = isSignificant(table.test?.p);
  const strength = table.cramersV == null ? null : strengthOfV(table.cramersV);

  /* headline */
  let headline: string;
  if (pair.gap === 0) {
    headline = `${groupHigh} and ${groupLow} were equally likely to ${names.toDo(outcome, result.row)}: ${pair.a} of each group.`;
  } else if (significant) {
    headline = `${groupHigh} were ${adverb(feature.gap)} likely than ${groupLow} to ${names.toDo(outcome, result.row)}: ${pair.a} compared with ${pair.b}, a gap of ${pair.gapText}.`;
  } else if (table.test) {
    headline = `There is no clear evidence that ${y} differs by ${x}: ${pair.a} of ${groupHigh} and ${pair.b} of ${groupLow} ${did}, a gap that could be due to chance.`;
  } else {
    headline = `${pair.a} of ${groupHigh} ${did}, compared with ${pair.b} of ${groupLow}, but this table is too sparse for a significance test.`;
  }

  /* control variable */
  const control = result.control && result.layers ? readControl(result, table, feature, names, did) : null;
  if (control) headline = control.headline;

  /* details */
  const details: string[] = [];
  const howToRead = `The percentages add up to 100% within each category of ${x}, so compare them across those categories, one answer at a time.`;
  const comparison =
    pair.gap === 0
      ? `Take ${quoted(outcome.label)}: the figure is ${pair.a} for both ${groupHigh} and ${groupLow}.`
      : `Take ${quoted(outcome.label)}: ${bold(pair.a)} of ${groupHigh} compared with ${bold(pair.b)} of ${groupLow}, a gap of ${pair.gapText}.`;
  details.push(sentences(howToRead, comparison, !control && otherEnd(table, feature, groupHigh, groupLow)));

  if (control) details.push(control.layers, control.meaning);
  else {
    const others = describeOthers(result, table, feature, names, did, significant);
    if (others) details.push(others);
  }

  if (table.test) {
    const weighted = table.test.method === "rao-scott";
    const chance = explainChance(
      { p: table.test.p, nothing: `no relationship between ${x} and ${y}`, pattern: "differences at least this large" },
      names,
    );
    const whole = table.colCats.length > 2 || table.rowCats.length > 2 ? "whole table, not just the two groups above" : "table";
    details.push(
      sentences(
        `A chi-square test${weighted ? ", in a version adjusted for the survey weights (Rao–Scott)," : ""} asks whether chance could produce the pattern in the ${control ? "overall table, before the control" : whole}.`,
        chance,
      ),
    );
  } else {
    details.push("Too many cells are empty to compute a chi-square test, so there is no way to say here whether chance could produce this pattern. Combine categories and try again.");
  }

  if (table.cramersV != null && strength) {
    const v = size01(table.cramersV);
    details.push(
      `Cramér's V measures how strong the relationship is, from 0 (none) to 1 (perfect). Here it is ${bold(v)}${control ? " in the overall table" : ""}, which by common rules of thumb is ${relationship(strength)}.${significant ? "" : " Because chance could produce a value like this, do not read much into it."}`,
    );
  }

  /* cautions */
  const cautions: string[] = [];
  cautions.push(...engineCautions(result, names, result.sample.nValid >= SMALL_GROUP ? ["SMALL_GROUP"] : []));
  if (result.sample.nValid >= SMALL_GROUP) {
    const small = control
      ? result.layers!.flatMap((layer) =>
          layer.table.colCats.flatMap((category, c) => (layer.table.colTotals[c].n < SMALL_GROUP ? [`${quoted(`${layer.category.label}: ${category.label}`)}`] : [])),
        )
      : table.colCats.filter((_, c) => table.colTotals[c].n < SMALL_GROUP).map((category) => quoted(category.label));
    const text = smallGroupCaution(small, names);
    if (text) cautions.push(text);
  }
  if (significant && strength && (isSlight(strength) || feature.gap < NOTABLE_POINTS)) {
    const text = practicalCaution(result.sample.nValid, pair.gap === 0 ? `Cramér's V is ${size01(table.cramersV!)}` : `the gap is ${pair.gapText}, and Cramér's V is ${size01(table.cramersV!)}`, names);
    if (text) cautions.push(text);
  }
  if (!conventionalPair(table.colCats, table.colTotals.map(({ n }) => n), result.col) && table.colCats.length > 8) {
    cautions.push(`With ${countWord(table.colCats.length)} groups, the widest gap between any two of them is partly luck: some group has to come out highest and some group lowest.`);
  }
  if (looksSwapped(result, dataset)) {
    cautions.push(`The usual setup puts the explanation (the independent variable) in the columns and the outcome in the rows. This table treats ${x} as the explanation for ${y}. If you meant the reverse, swap the two variables.`);
  }
  if (significant || control?.pattern === "emerges" || control?.pattern === "differs") cautions.push(groupCausation(result, dataset, names, result.control && names.variable(result.control)));
  cautions.push(...closing);
  return { headline, details, cautions };
}

/** With three or more answers: the answer where the gap runs the other way, if it is worth a mention. */
function otherEnd(table: CrosstabTable, feature: Feature, groupHigh: string, groupLow: string): string | null {
  if (table.rowCats.length < 3 || feature.gap < NOTABLE_POINTS) return null;
  let row = -1;
  let largest = NOTABLE_POINTS;
  table.rowCats.forEach((_, r) => {
    const reverse = table.colPercent[r][feature.low] - table.colPercent[r][feature.high];
    if (reverse > largest) [row, largest] = [r, reverse];
  });
  if (row < 0) return null;
  const pair = percentPair(table.colPercent[row][feature.low], table.colPercent[row][feature.high]);
  return `For ${quoted(table.rowCats[row].label)} the gap runs the other way: ${pair.a} of ${groupLow} compared with ${pair.b} of ${groupHigh}.`;
}

/** Where the remaining groups fall on the featured answer: a trend if they are ordered, a comparison if not. */
function describeOthers(result: CrosstabResult, table: CrosstabTable, feature: Feature, names: Names, did: string, significant: boolean): string | null {
  if (table.colCats.length < 3) return null;
  const line = table.colPercent[feature.row];
  const answer = quoted(table.rowCats[feature.row].label);
  const x = names.variable(result.col);
  const large = largeEnough(table.colTotals.map(({ n }) => n));

  if (isOrdered(result.col)) {
    if (large.length < 3) return null;
    const values = large.map((c) => line[c]);
    const trend = trendOf(values, 2);
    const series = values.length <= 10 ? list(values.map(percent)) : `${percent(values[0])} at one end and ${percent(values[values.length - 1])} at the other`;
    const left = table.colCats.length - large.length;
    return sentences(
      trendSentence(trend, `The share who ${did}`, x, [quoted(table.colCats[large[0]].label), quoted(table.colCats[large[large.length - 1]].label)], series, significant),
      left > 0 && `Categories with fewer than ${SMALL_GROUP} ${names.unit.many} are not counted here.`,
    );
  }

  const others = table.colCats.map((_, c) => c).filter((c) => c !== feature.high && c !== feature.low);
  if (others.length > 4) {
    const values = others.map((c) => line[c]);
    return `The other ${countWord(others.length)} groups ranged from ${percent(Math.min(...values))} to ${percent(Math.max(...values))} for ${answer}.`;
  }
  const between = others.every((c) => line[c] <= line[feature.high] && line[c] >= line[feature.low]);
  const figures = list(others.map((c) => `${names.group(table.colCats[c], result.col)} (${percent(line[c])})`));
  return between && feature.gap >= NOTABLE_POINTS ? `In between ${others.length === 1 ? "come" : "are"} ${figures}.` : `The figures for the other groups are: ${figures}.`;
}

/** Effective cases per case: below 1 when unequal weights make the sample less informative. */
const efficiencyOf = ({ nValid, effectiveN }: CrosstabResult["sample"]) => (effectiveN && nValid ? Math.min(1, effectiveN / nValid) : 1);

const featureSe = (table: CrosstabTable, { row, high, low }: Feature, efficiency: number) =>
  Math.hypot(columnSe(table, row, high, efficiency), columnSe(table, row, low, efficiency));

/** Standard error of a column percentage, in points, using the effective sample size when weighted. */
function columnSe(table: CrosstabTable, row: number, col: number, efficiency: number): number {
  const p = table.colPercent[row][col] / 100;
  return 100 * Math.sqrt((p * (1 - p)) / Math.max(1, table.colTotals[col].n * efficiency));
}

function readControl(result: CrosstabResult, table: CrosstabTable, feature: Feature, names: Names, did: string) {
  const efficiency = efficiencyOf(result.sample);
  const rowCode = table.rowCats[feature.row].code;
  const highCode = table.colCats[feature.high].code;
  const lowCode = table.colCats[feature.low].code;

  const layers = result.layers!.map(({ category, table: layer }): LayerGap => {
    const row = layer.rowCats.findIndex(({ code }) => code === rowCode);
    const high = layer.colCats.findIndex(({ code }) => code === highCode);
    const low = layer.colCats.findIndex(({ code }) => code === lowCode);
    const label = names.group(category, result.control!);
    if (high < 0 || low < 0) return { label, gap: NaN, se: NaN, n1: 0, n2: 0 };
    // An answer nobody in this layer gave is missing from its table: 0% in both groups.
    const gap = row < 0 ? 0 : layer.colPercent[row][high] - layer.colPercent[row][low];
    const se = row < 0 ? 0 : Math.hypot(columnSe(layer, row, high, efficiency), columnSe(layer, row, low, efficiency));
    return { label, gap, se, n1: layer.colTotals[high].n, n2: layer.colTotals[low].n };
  });
  const reading = classifyControl({
    overall: feature.gap,
    overallSe: featureSe(table, feature, efficiency),
    layers,
    minimum: NOTABLE_POINTS,
  });
  const first = names.group(table.colCats[feature.high], result.col);
  const second = names.group(table.colCats[feature.low], result.col);
  const words = {
    gapName: `The gap between ${first} and ${second} in the share who ${did}`,
    first,
    second,
    control: names.variable(result.control!),
    cause: names.variable(result.col),
    size: (gap: number) => points(roundPoints(gap)),
  };
  // Use the same rounding for the overall gap as the comparison above it.
  const pair = percentPair(table.colPercent[feature.row][feature.high], table.colPercent[feature.row][feature.low]);
  return {
    headline: controlHeadline(reading, pair.gap, { ...words, size: (gap) => (gap === pair.gap ? pair.gapText : words.size(gap)) }, names.unit.many),
    pattern: reading.pattern,
    layers: layerSentence(reading, words, names),
    meaning: controlMeaning(reading, words),
  };
}

/** Heuristic: a demographic in the rows and an attitude or behavior in the columns is probably upside down. */
function looksSwapped(result: CrosstabResult, dataset: Dataset): boolean {
  const demographic = (name: string) => dataset.hasVariable(name) && /demograph/i.test(dataset.variable(name).topic);
  return demographic(result.row.name) && !demographic(result.col.name);
}
