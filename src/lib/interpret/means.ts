import type { Dataset } from "@/lib/data/dataset";
import type { MeansResult, MeansTable } from "@/lib/stats/types";
import { engineCautions, groupCausation, ordinalCaution, practicalCaution, sampleCautions, SMALL_GROUP, smallGroupCaution } from "./cautions";
import { explainChance, isSignificant } from "./chance";
import { isOrdered, largeEnough, trendOf, trendSentence } from "./compare";
import { classifyControl, controlHeadline, controlMeaning, layerSentence, type LayerGap } from "./control";
import { isZeroOne, makeNames, measureOf, oneCategory, scaleNote, type Names } from "./names";
import { isSlight, relationship, sharePhrase, size01, strengthOfEta } from "./strength";
import { bold, countWord, decimalsFor, fixed, list, percent, percentPair, points, quoted, roundedPair, roundPoints, sentences } from "./text";
import type { Interpretation } from "./types";

interface Scale {
  /** The outcome is coded 0/1: means are read as percentages. */
  share: boolean;
  /** One mean, with its unit. */
  value(mean: number): string;
  /** Two means and their gap, rounded consistently. */
  pair(a: number, b: number): { a: string; b: string; gap: string; equal: boolean };
  /** An absolute gap, with its unit. */
  gap(size: number): string;
  /** Two absolute gaps: "0.18 to 0.47 points". */
  range(low: number, high: number): string;
}

export function interpretMeans(result: MeansResult, dataset: Dataset): Interpretation {
  const refs = [result.outcome, result.group, ...(result.control ? [result.control] : [])];
  const names = makeNames(result, dataset, refs);
  const { table } = result;
  const y = names.variable(result.outcome);
  const x = names.variable(result.group);
  const scale = makeScale(result, dataset);
  const closing = sampleCautions(result, dataset, names);

  if (table.groups.length < 2) {
    const only = table.groups[0];
    return {
      headline: `There is nothing to compare: everyone in this analysis is in the same category of ${x}${only ? `, ${quoted(only.category.label)}` : ""}.`,
      details: ["Comparing means needs at least two groups. Check the filters, or choose a different grouping variable."],
      cautions: [...engineCautions(result, names), ...closing],
    };
  }

  const { high, low } = highestAndLowest(table);
  const top = table.groups[high];
  const bottom = table.groups[low];
  const groupHigh = names.group(top.category, result.group);
  const groupLow = names.group(bottom.category, result.group);
  const pair = scale.pair(top.mean, bottom.mean);
  const two = table.groups.length === 2;
  const significant = isSignificant(table.test?.p);
  const one = oneCategory(result.outcome, dataset);
  const did = names.did(one, result.outcome);
  const strength = table.etaSquared == null ? null : strengthOfEta(table.etaSquared);
  const comparable = largeEnough(table.groups.map(({ n }) => n));
  const among = two || comparable.length === 2 ? "" : comparable.length < table.groups.length ? ` of the ${countWord(comparable.length)} groups with at least ${SMALL_GROUP} ${names.unit.many}` : ` of the ${countWord(table.groups.length)} groups`;

  /* headline */
  const subject = scale.share ? `The share who ${did}` : `Average ${y}`;
  let headline: string;
  if (pair.equal) headline = `${subject} was the same for ${groupHigh} and ${groupLow}${two ? "" : ", the groups furthest apart"}: ${pair.a}.`;
  else if (!table.test) headline = `${subject} was ${pair.a} for ${groupHigh} and ${pair.b} for ${groupLow}, but there is not enough information for a significance test.`;
  else if (!significant) headline = `There is no clear evidence that ${scale.share ? `the share who ${did}` : `average ${y}`} differs by ${x}: ${two ? "it was" : "it ranged from"} ${two ? `${pair.a} for ${groupHigh} and ${pair.b} for ${groupLow}` : `${pair.b} for ${groupLow} to ${pair.a} for ${groupHigh}`}, a gap that could be due to chance.`;
  else if (two) headline = `${subject} was higher for ${groupHigh} (${pair.a}) than for ${groupLow} (${pair.b}), a gap of ${pair.gap}.`;
  else headline = `${subject} was highest for ${groupHigh} (${pair.a}) and lowest for ${groupLow} (${pair.b}), a gap of ${pair.gap}.`;

  const control = result.control && result.layers ? readControl(result, scale, high, low, names, subject) : null;
  if (control) headline = control.headline;

  /* details */
  const details: string[] = [];
  const ordinal = result.outcome.level === "ordinal" || !scale.share ? scaleNote(result.outcome, dataset) : null;
  const intro = scale.share
    ? `${y} is coded 1 for ${quoted(one.label)} and 0 otherwise, so each group's average is the share who ${did}.`
    : `Each number is the average of ${y} within one group${ordinal ? `, on a scale ${ordinal}` : ""}.`;
  const contrast = pair.equal
    ? `The averages for ${groupHigh} and ${groupLow} are the same at this level of rounding, ${pair.a}.`
    : two
      ? `The ${scale.share ? "share" : "average"} is ${bold(pair.a)} for ${groupHigh} and ${bold(pair.b)} for ${groupLow}, a gap of ${pair.gap}.`
      : `The widest contrast${among} is between ${groupHigh} and ${groupLow}: ${bold(pair.a)} compared with ${bold(pair.b)}, a gap of ${pair.gap}.`;
  details.push(sentences(intro, contrast, !pair.equal && inPerspective(table, top.mean - bottom.mean, scale)));

  if (control) details.push(control.layers, control.meaning);
  else if (!two) {
    const rest = describeRest(result, table, comparable, high, low, scale, names, subject, significant);
    if (rest) details.push(rest);
  }

  if (table.test) {
    const weighted = table.test.method.startsWith("svy");
    const what = two ? "A t-test asks whether two averages differ by more than chance would produce" : "An F-test asks whether the group averages, taken together, differ by more than chance would produce";
    details.push(
      sentences(
        `${what}${weighted ? "; this version allows for the survey weights" : ""}.`,
        explainChance({ p: table.test.p, nothing: `no difference in ${scale.share ? `the share who ${did}` : `average ${y}`} between the groups${control ? " (before the control)" : ""}`, pattern: two ? "a gap at least this large" : "differences at least this large" }, names),
        two && !control && interval(table, scale),
      ),
    );
  } else {
    details.push("The groups are too small, or their answers vary too little, to compute a significance test. There is no way to say here whether chance could produce this pattern.");
  }

  if (table.etaSquared != null && strength) {
    details.push(
      `Eta-squared is the share of all the variation in ${y} that lies between the groups rather than inside them. Here it is ${bold(size01(table.etaSquared))}, or ${sharePhrase(table.etaSquared)}, which by common rules of thumb is ${relationship(strength)}.${table.etaSquared < 0.5 ? ` Most of the variation is among ${names.unit.many} in the same group.` : ""}`,
    );
  }

  /* cautions */
  const cautions = engineCautions(result, names, ["ORDINAL_AS_NUMERIC", ...(result.sample.nValid >= SMALL_GROUP ? (["SMALL_GROUP"] as const) : [])]);
  if (result.sample.nValid >= SMALL_GROUP) {
    const small = control
      ? result.layers!.flatMap((layer) => layer.table.groups.filter((g) => g.n < SMALL_GROUP).map((g) => quoted(`${layer.category.label}: ${g.category.label}`)))
      : table.groups.filter((g) => g.n < SMALL_GROUP).map((g) => quoted(g.category.label));
    const text = smallGroupCaution(small, names);
    if (text) cautions.push(text);
  }
  if (significant && strength && isSlight(strength)) {
    const text = practicalCaution(result.sample.nValid, `the widest gap is ${pair.gap}, and eta-squared is ${sharePhrase(table.etaSquared!)}`, names);
    if (text) cautions.push(text);
  }
  if (table.groups.length > 8 && !isOrdered(result.group)) {
    cautions.push(`With ${countWord(table.groups.length)} groups, the gap between the highest and the lowest is partly luck: some group has to come out on top and some group at the bottom.`);
  }
  if (result.warnings.some(({ code }) => code === "ORDINAL_AS_NUMERIC")) cautions.push(ordinalCaution([y])!);
  if (significant || control?.pattern === "emerges" || control?.pattern === "differs") cautions.push(groupCausation(result, dataset, names, result.control && names.variable(result.control)));
  cautions.push(...closing);
  return { headline, details, cautions };
}

function makeScale(result: MeansResult, dataset: Dataset): Scale {
  if (isZeroOne(result.outcome, dataset)) {
    return {
      share: true,
      value: (mean) => percent(100 * mean),
      pair: (a, b) => {
        const pair = percentPair(100 * a, 100 * b);
        return { a: pair.a, b: pair.b, gap: pair.gapText, equal: pair.gap === 0 };
      },
      gap: (size) => points(roundPoints(100 * size)),
      range: (low, high) => `${fixed(100 * low, 1)} to ${fixed(100 * high, 1)} percentage points`,
    };
  }
  const measure = measureOf(result.outcome, dataset);
  const digits = decimalsFor(result.table.overall.sd);
  return {
    share: false,
    value: (mean) => measure.value(fixed(mean, digits)),
    pair: (a, b) => {
      const pair = roundedPair(a, b, digits);
      return { a: measure.value(fixed(pair.a, pair.digits)), b: measure.value(fixed(pair.b, pair.digits)), gap: measure.gap(fixed(pair.gap, pair.digits)), equal: pair.gap === 0 };
    },
    gap: (size) => measure.gap(fixed(Math.abs(size), digits)),
    range: (low, high) => `${fixed(low, digits)} to ${measure.gap(fixed(high, digits))}`,
  };
}

function highestAndLowest(table: MeansTable): { high: number; low: number } {
  const candidates = largeEnough(table.groups.map(({ n }) => n));
  let high = candidates[0];
  let low = candidates[0];
  for (const i of candidates) {
    if (table.groups[i].mean > table.groups[high].mean) high = i;
    if (table.groups[i].mean < table.groups[low].mean) low = i;
  }
  if (high === low) low = candidates[1];
  return { high, low };
}

/** The gap in standard deviations, defined on the spot. Not useful for shares. */
function inPerspective(table: MeansTable, gap: number, scale: Scale): string | null {
  const { sd } = table.overall;
  if (scale.share || !(sd > 0)) return null;
  const ratio = gap / sd;
  const size = ratio < 0.095 ? "less than a tenth of a standard deviation" : `about ${fixed(ratio, 1)} standard deviations`;
  return `For scale, the standard deviation (roughly how far a typical value is from the average) is ${scale.gap(sd)}, so the gap is ${size}.`;
}

function interval(table: MeansTable, scale: Scale): string | null {
  const difference = table.difference;
  if (!difference || !Number.isFinite(difference.ciLow) || !Number.isFinite(difference.ciHigh)) return null;
  // Orient the interval like the gap in the text: higher group minus lower group.
  const flip = difference.estimate < 0;
  const low = flip ? -difference.ciHigh : difference.ciLow;
  const high = flip ? -difference.ciLow : difference.ciHigh;
  const range =
    low >= 0 ? `from ${scale.range(low, high)}` : `from ${scale.gap(low)} in the other direction to ${scale.gap(high)} in this one, so it includes no gap at all`;
  return `The 95% confidence interval, a range of plausible values for the true gap, runs ${range}.`;
}

function describeRest(
  result: MeansResult,
  table: MeansTable,
  comparable: number[],
  high: number,
  low: number,
  scale: Scale,
  names: Names,
  subject: string,
  significant: boolean,
): string | null {
  if (isOrdered(result.group) && comparable.length >= 3) {
    const values = comparable.map((i) => table.groups[i].mean);
    const trend = trendOf(values, scale.share ? 0.02 : 0.05 * table.overall.sd);
    const series = values.length <= 10 ? list(values.map(scale.value)) : `${scale.value(values[0])} at one end and ${scale.value(values[values.length - 1])} at the other`;
    return sentences(
      trendSentence(trend, subject, names.variable(result.group), [quoted(table.groups[comparable[0]].category.label), quoted(table.groups[comparable[comparable.length - 1]].category.label)], series, significant),
      comparable.length < table.groups.length && `Categories with fewer than ${SMALL_GROUP} ${names.unit.many} are not counted here.`,
    );
  }
  const others = table.groups.map((_, i) => i).filter((i) => i !== high && i !== low);
  if (others.length === 0) return null;
  if (others.length > 4) {
    const means = others.map((i) => table.groups[i].mean);
    return `The other ${countWord(others.length)} groups ranged from ${scale.value(Math.min(...means))} to ${scale.value(Math.max(...means))}.`;
  }
  const between = others.every((i) => table.groups[i].mean <= table.groups[high].mean && table.groups[i].mean >= table.groups[low].mean);
  const figures = list(others.map((i) => `${names.group(table.groups[i].category, result.group)} (${scale.value(table.groups[i].mean)})`));
  return between ? `In between ${others.length === 1 ? "come" : "are"} ${figures}.` : `The figures for the other groups are: ${figures}.`;
}

function readControl(result: MeansResult, scale: Scale, high: number, low: number, names: Names, subject: string) {
  const { table } = result;
  const top = table.groups[high];
  const bottom = table.groups[low];
  const layers = result.layers!.map(({ category, table: layer }): LayerGap => {
    const a = layer.groups.find((group) => group.category.code === top.category.code);
    const b = layer.groups.find((group) => group.category.code === bottom.category.code);
    const label = names.group(category, result.control!);
    if (!a || !b) return { label, gap: NaN, se: NaN, n1: 0, n2: 0 };
    return { label, gap: a.mean - b.mean, se: Math.hypot(a.se, b.se), n1: a.n, n2: b.n };
  });
  const reading = classifyControl({
    overall: top.mean - bottom.mean,
    overallSe: Math.hypot(top.se, bottom.se),
    layers,
    minimum: scale.share ? 0.05 : 0.1 * table.overall.sd,
  });
  const first = names.group(top.category, result.group);
  const second = names.group(bottom.category, result.group);
  const overall = top.mean - bottom.mean;
  const words = {
    gapName: `The gap between ${first} and ${second} in ${subject.charAt(0).toLowerCase()}${subject.slice(1)}`,
    first,
    second,
    control: names.variable(result.control!),
    cause: names.variable(result.group),
    size: (gap: number) => (gap === overall ? scale.pair(top.mean, bottom.mean).gap : scale.gap(gap)),
  };
  return {
    headline: controlHeadline(reading, overall, words, names.unit.many),
    pattern: reading.pattern,
    layers: layerSentence(reading, words, names),
    meaning: controlMeaning(reading, words),
  };
}
