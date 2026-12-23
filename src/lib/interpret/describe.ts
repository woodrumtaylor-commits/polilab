import type { Dataset } from "@/lib/data/dataset";
import type { DescribeResult, FrequencyRow, NumericSummary } from "@/lib/stats/types";
import { engineCautions, sampleCautions, SMALL_GROUP, smallGroupCaution } from "./cautions";
import { makeNames, measureOf, scaleNote, type Names } from "./names";
import { bold, countWord, decimalsFor, fixed, list, percent, percentPair, plural, points, quoted, roundedPair, sentences } from "./text";
import type { Interpretation } from "./types";

const Z = 1.96;

export function interpretDescribe(result: DescribeResult, dataset: Dataset): Interpretation {
  const names = makeNames(result, dataset, [result.variable]);
  const reading = result.summary
    ? describeNumber(result, result.summary, dataset, names)
    : describeCategories(result, result.frequencies ?? [], names);
  const cautions = engineCautions(result, names);
  if (!result.summary && result.sample.nValid >= SMALL_GROUP) {
    const small = (result.frequencies ?? []).filter((row) => row.n < SMALL_GROUP).map((row) => quoted(row.label));
    // Rare answers matter only if someone wants to say something about the people who gave them.
    const text = small.length > 0 && small.length <= 4 && smallGroupCaution(small, names);
    if (text) cautions.push(text);
  }
  return { ...reading, cautions: [...cautions, ...sampleCautions(result, dataset, names)] };
}

function describeCategories(result: DescribeResult, rows: FrequencyRow[], names: Names): Pick<Interpretation, "headline" | "details"> {
  const { many } = names.unit;
  const name = names.variable(result.variable);
  const answer = (row: FrequencyRow) => quoted(row.label);
  const sorted = [...rows].sort((a, b) => b.percent - a.percent);
  const [first, second] = sorted;
  if (!first) return { headline: `There are no answers to describe for ${name}.`, details: [] };
  if (!second) {
    return {
      headline: `Everyone in this analysis is in the same category of ${name}: ${answer(first)}.`,
      details: [`With a single category there is no variation to describe. Check whether a filter fixes the answer.`],
    };
  }

  const tied = sorted.filter((row) => first.percent - row.percent < 1e-9);
  const pair = percentPair(first.percent, second.percent);
  const total = result.sample.nValid;
  // The two shares come from the same people, so their sampling errors are linked.
  const effective = Math.max(1, result.sample.effectiveN ?? total);
  const [p, q] = [first.percent / 100, second.percent / 100];
  const leadSe = 100 * Math.sqrt(Math.max(0, p + q - (p - q) ** 2) / effective);
  const lead = first.percent - second.percent;
  const majority = first.percent - Z * first.se > 50;

  const tooClose = tied.length === 1 && names.unit.survey && lead < Z * leadSe;

  let headline: string;
  if (tied.length > 1) {
    headline = `The most common categories of ${name} are tied: ${list(tied.map(answer))}, each with ${percent(first.percent)}.`;
  } else if (tooClose) {
    headline = `${answer(first)} (${pair.a}) and ${answer(second)} (${pair.b}) are the most common categories of ${name}, too close to say which is larger in the population.`;
  } else {
    headline = `The most common category of ${name} is ${answer(first)}, with ${pair.a} of ${many}${rows.length === 2 ? `, compared with ${pair.b} for ${answer(second)}` : `, followed by ${answer(second)} with ${pair.b}`}.`;
  }

  const details: string[] = [];
  const rest = sorted.slice(2);
  details.push(
    sentences(
      `The table sorts ${plural(total, names.unit.one, many)} into ${countWord(rows.length)} categories, and the percentages add up to 100%.`,
      tied.length === 1 && (first.percent > 50
        ? `${answer(first)} has a **majority** of this sample (more than half).`
        : `${answer(first)} is a **plurality**: the largest group, but not more than half.`),
      rest.length === 1 && `The remaining category, ${answer(rest[0])}, has ${percent(rest[0].percent)}.`,
      rest.length > 1 && `The smallest category is ${answer(rest[rest.length - 1])}, with ${percent(rest[rest.length - 1].percent)}.`,
    ),
  );
  if (result.median) {
    details.push(
      `The categories have an order, so there is a middle: if everyone were lined up from the lowest category to the highest, the person halfway along would be in ${bold(quoted(result.median.label))}. That is the **median** category.`
        .replace("everyone", names.unit.survey ? "everyone" : `all the ${many}`)
        .replace("the person", `the ${names.unit.one}`),
    );
  }
  if (names.unit.survey && first.se > 0) {
    details.push(
      sentences(
        `A survey reaches only a sample, so each percentage is an estimate. For ${answer(first)}, the estimate is ${fixed(first.percent, 1)}%, and the **margin of error** is about ${points(Number((Z * first.se).toFixed(1)))} either way. That gives a 95% confidence interval, a range of plausible values for the population, of ${fixed(first.ciLow, 1)}% to ${fixed(first.ciHigh, 1)}%.`,
        tooClose && `Its lead over ${answer(second)}, ${pair.gapText}, is small enough that the order could be different in the population.`,
        !tooClose && first.percent > 50 && !majority && `Because that range includes 50%, the survey cannot settle whether this is a majority of the population.`,
      ),
    );
  }
  return { headline, details };
}

function describeNumber(result: DescribeResult, summary: NumericSummary, dataset: Dataset, names: Names): Pick<Interpretation, "headline" | "details"> {
  const { many, one, survey } = names.unit;
  const name = names.variable(result.variable);
  const measure = measureOf(result.variable, dataset);
  const { mean, median, sd, min, max, q1, q3 } = summary;
  if (!(sd > 0)) {
    return {
      headline: `Everyone in this analysis has the same value of ${name}: ${measure.value(plain(mean))}.`.replace("Everyone", survey ? "Everyone" : `Every ${one}`),
      details: [summary.n === 1 ? `There is only one ${one}, so there is no spread to describe.` : "With a single value there is no spread to describe. Check whether a filter fixes it."],
    };
  }
  const digits = decimalsFor(sd);
  const pair = roundedPair(mean, median, digits);
  const meanText = measure.value(fixed(mean, digits));
  const headline =
    pair.gap === 0
      ? `Average ${name} is ${meanText}, the same as the median.`
      : `Average ${name} is ${meanText}, and the median is ${measure.value(plain(median))}.`;

  const scale = scaleNote(result.variable, dataset);
  const skew = skewness(result);
  const details: string[] = [];
  details.push(
    sentences(
      `The **mean** (average) is ${meanText}${scale ? ` on a scale ${scale}` : ""}. The **median** is ${measure.value(plain(median))}: at least half of ${many} are at or below it, and at least half are at or above it.`,
      shape(skew, mean - median),
    ),
  );
  details.push(
    sentences(
      `The **standard deviation**, ${measure.gap(fixed(sd, digits))}, is roughly how far a typical ${one} is from the average.`,
      q1 === q3 ? `At least half of ${many} are at exactly ${measure.value(plain(q1))}.` : `With everyone lined up in order, the middle half run from ${plain(q1)} to ${measure.value(plain(q3))}.`.replace("everyone", survey ? "everyone" : `all the ${many}`),
      `The full range is ${plain(min)} to ${measure.value(plain(max))}.`,
    ),
  );
  const mode = result.mode;
  if (mode && result.frequencies && result.frequencies.length <= 12) {
    const top = result.frequencies.find((row) => row.code === mode[0].code);
    if (top) details.push(mode.length > 1 ? `The most common values are tied: ${list(mode.map(({ label }) => label))}, each with ${percent(top.percent)}.` : `The single most common value is ${top.label}, with ${percent(top.percent)} of ${many}.`);
  }
  if (survey && summary.se > 0) {
    const half = (summary.ciHigh - summary.ciLow) / 2;
    const edge = Math.max(digits, Math.min(6, -Math.floor(Math.log10(half))));
    details.push(
      `A survey reaches only a sample, so the average is an estimate. Its **margin of error** is about ${measure.gap(fixed(half, edge))} either way: the 95% confidence interval, a range of plausible values for the population average, runs from ${fixed(summary.ciLow, edge)} to ${measure.value(fixed(summary.ciHigh, edge))}.`,
    );
  }
  return { headline, details };
}

/** A data value as recorded, without pointless decimals. */
const plain = (value: number) => fixed(value, Number.isInteger(value) ? 0 : Math.abs(value) >= 1000 ? 0 : Math.abs(value) >= 10 ? 1 : 2);

/** Skewness (third standardized moment) from the frequency table or the histogram. */
function skewness(result: DescribeResult): number | null {
  const points = result.frequencies
    ? result.frequencies.map(({ code, percent: share }) => ({ x: code, share }))
    : (result.histogram ?? []).map(({ x0, x1, percent: share }) => ({ x: (x0 + x1) / 2, share }));
  const total = points.reduce((sum, { share }) => sum + share, 0);
  if (!(total > 0)) return null;
  const mean = points.reduce((sum, { x, share }) => sum + (x * share) / total, 0);
  const moment = (k: number) => points.reduce((sum, { x, share }) => sum + ((x - mean) ** k * share) / total, 0);
  const variance = moment(2);
  return variance > 0 ? moment(3) / variance ** 1.5 : null;
}

/** Under 0.5: roughly balanced. 0.5 to 1: somewhat lopsided. 1 or more: clearly lopsided. */
function shape(skew: number | null, meanMinusMedian: number): string | null {
  if (skew === null) return null;
  if (Math.abs(skew) < 0.5) return "The distribution is roughly balanced around its center, not strongly lopsided.";
  const high = skew > 0;
  const pulled = high === meanMinusMedian > 0 && meanMinusMedian !== 0;
  return sentences(
    `The distribution is ${Math.abs(skew) >= 1 ? "clearly" : "somewhat"} lopsided, with a longer tail toward ${high ? "high" : "low"} values.`,
    pulled && `That tail pulls the mean ${high ? "above" : "below"} the median.`,
  );
}
