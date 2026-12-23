import type { Dataset } from "@/lib/data/dataset";
import type { CorrelationResult, ScatterPoints, VarRef } from "@/lib/stats/types";
import { engineCautions, ordinalCaution, practicalCaution, sampleCautions, slopeCausation } from "./cautions";
import { explainChance, isSignificant } from "./chance";
import { largerStep, outcomeWords, perStep } from "./effects";
import { isZeroOne, makeNames, oneCategory, rangeOf, type Names } from "./names";
import { index, isSlight, relationship, sharePhrase, size01, strengthOfR } from "./strength";
import { bold, plainLabel, quoted, sentences } from "./text";
import type { Interpretation } from "./types";

export function interpretCorrelation(result: CorrelationResult, dataset: Dataset): Interpretation {
  const names = makeNames(result, dataset, [result.x, result.y]);
  const x = names.variable(result.x);
  const y = names.variable(result.y);
  const { r, r2, test, line } = result;
  const strength = strengthOfR(r);
  const significant = isSignificant(test.p);
  const { many } = names.unit;
  const rText = index(r);
  const direction = r > 0 ? "positive" : "negative";
  const perfect = Math.abs(r) > 1 - 1e-9;

  let headline: string;
  if (!significant) headline = `There is no clear evidence of a straight-line relationship between ${x} and ${y} (r = ${rText}).`;
  else if (perfect) headline = `${x} and ${y} are perfectly related: every point falls on one straight line (r = ${rText}).`;
  else if (strength === "almost none") headline = `${x} and ${y} are barely related: the correlation is close to zero (r = ${rText}).`;
  else headline = `${withMore(result.x, dataset, names)} ${tendency(result.y, r > 0, dataset, names)}, ${relationship(strength)} (r = ${rText}).`;

  const details: string[] = [];
  details.push(
    sentences(
      `The correlation, **r**, runs from \u22121 to 1. The sign gives the direction, and the distance from 0 gives the strength.`,
      Number(rText.replace("\u2212", "-")) === 0
        ? `Here r is 0 to three decimals, which means almost no straight-line relationship.`
        : `Here r is ${bold(rText)}: the direction is ${direction}, and by common rules of thumb this is ${relationship(strength)}.`,
      `Squaring it gives r-squared, ${size01(r2)}: a straight line based on ${x} accounts for ${sharePhrase(r2)} of the variation in ${y}.`,
    ),
  );

  const outcome = outcomeWords(result.y, dataset, names);
  const step = largerStep(result.x, dataset);
  const slope = isZeroOne(result.x, dataset)
    ? `${outcome.subject} is ${outcome.shift(line.slope)} for ${names.group(oneCategory(result.x, dataset), result.x)} than for the other ${many}`
    : `${perStep(result.x, dataset, names)}, ${outcome.subject} is ${outcome.shift(line.slope)}`;
  details.push(
    sentences(
      `The best-fitting line puts the relationship in real units: ${slope}.`,
      step !== null && line.slope !== 0 && `${perStep(result.x, dataset, names, step)}, that adds up to ${outcome.amount(line.slope * step)}.`,
      !significant && "Because this slope could be due to chance, do not build an argument on it.",
    ),
  );
  if (!perfect) {
    details.push(explainChance({ p: test.p, nothing: `no straight-line relationship between ${x} and ${y}`, pattern: "a correlation at least this far from 0" }, names));
  }

  const cautions = engineCautions(result, names, ["ORDINAL_AS_NUMERIC"]);
  if (significant && isSlight(strength)) {
    const text = practicalCaution(result.sample.nValid, `r is ${rText}, and r-squared is ${sharePhrase(r2)}`, names);
    if (text) cautions.push(text);
  }
  const influence = mostInfluential(result);
  if (influence) cautions.push(influence);
  if (bends(result.points)) {
    cautions.push("The points follow a curve more closely than a straight line, and r only measures straight-line patterns. Look at the scatterplot before relying on r.");
  } else if (!significant || isSlight(strength)) {
    cautions.push("A correlation only picks up straight-line patterns. A curved relationship can have an r near 0, so check the scatterplot as well.");
  }
  const ordinals = result.warnings.some(({ code }) => code === "ORDINAL_AS_NUMERIC") ? [result.x, result.y].filter(({ level }) => level === "ordinal") : [];
  const ordinal = ordinalCaution(ordinals.map((ref) => names.variable(ref)));
  if (ordinal) cautions.push(ordinal);
  if (significant) cautions.push(slopeCausation(result, dataset, names, x));
  cautions.push(...sampleCautions(result, dataset, names));
  return { headline, details, cautions };
}

/** Who is at the high end of x: `people with higher values of *Age*`, `people closer to the "Very conservative" end of ...`. */
function withMore(ref: VarRef, dataset: Dataset, names: Names): string {
  if (isZeroOne(ref, dataset)) return names.group(oneCategory(ref, dataset), ref);
  const range = ref.level === "ordinal" ? rangeOf(ref, dataset) : null;
  if (range) return `${names.unit.many} closer to the ${quoted(dataset.labelFor(ref.name, range.max))} end of ${names.variable(ref)}`;
  return `${names.unit.many} with higher values of ${names.variable(ref)}`;
}

function tendency(ref: VarRef, up: boolean, dataset: Dataset, names: Names): string {
  if (isZeroOne(ref, dataset)) return `are ${up ? "more" : "less"} likely to ${names.toDo(oneCategory(ref, dataset), ref)}`;
  const range = ref.level === "ordinal" ? rangeOf(ref, dataset) : null;
  if (range) return `tend to be closer to the ${quoted(dataset.labelFor(ref.name, up ? range.max : range.min))} end of ${names.variable(ref)}`;
  return `tend to have ${up ? "higher" : "lower"} values of ${names.variable(ref)}`;
}

/** Points as x, y and a share (1 each unless the plot is made of bubbles). */
function unpack(points: ScatterPoints): { x: number[]; y: number[]; w: number[] } {
  if (points.mode === "cells") {
    return { x: points.cells.map((c) => c.x), y: points.cells.map((c) => c.y), w: points.cells.map((c) => c.percent) };
  }
  return { x: points.x, y: points.y, w: points.x.map(() => 1) };
}

/**
 * True when adding a squared term to the line raises R² by at least .03, with at least 30 points.
 * Works on the plotted points, which is accurate enough for a hint to look at the plot.
 */
function bends(points: ScatterPoints): boolean {
  const { x, y, w } = unpack(points);
  if (x.length < (points.mode === "cells" ? 6 : 30)) return false;
  const total = w.reduce((a, b) => a + b, 0);
  const dot = (a: number[], b: number[]) => a.reduce((sum, value, i) => sum + w[i] * value * b[i], 0);
  const centered = (v: number[]) => {
    const mean = v.reduce((sum, value, i) => sum + w[i] * value, 0) / total;
    return v.map((value) => value - mean);
  };
  const without = (v: number[], u: number[]) => {
    const size = dot(u, u);
    return size > 0 ? v.map((value, i) => value - (dot(v, u) / size) * u[i]) : v;
  };
  const cx = centered(x);
  const cy = centered(y);
  const square = without(centered(cx.map((value) => value * value)), cx);
  const [ss, sy] = [dot(square, square), dot(cy, cy)];
  if (!(sy > 0) || !(ss > 1e-9 * dot(cx, cx) ** 2 / total)) return false;
  return dot(square, cy) ** 2 / (ss * sy) >= 0.03;
}

/** Unweighted analyses that plot every case: warns when dropping one case moves r by .05 or more. */
function mostInfluential(result: CorrelationResult): string | null {
  const { points, sample, r } = result;
  if (points.mode !== "raw" || sample.weighted || points.x.length < 5) return null;
  const { x, y } = points;
  const n = x.length;
  const sum = { x: 0, y: 0, xx: 0, yy: 0, xy: 0 };
  const [x0, y0] = [x[0], y[0]];
  for (let i = 0; i < n; i++) {
    const [a, b] = [x[i] - x0, y[i] - y0];
    sum.x += a; sum.y += b; sum.xx += a * a; sum.yy += b * b; sum.xy += a * b;
  }
  let worst = { change: 0, i: -1, r: 0 };
  for (let i = 0; i < n; i++) {
    const [a, b] = [x[i] - x0, y[i] - y0];
    const m = n - 1;
    const [sx, sy] = [sum.x - a, sum.y - b];
    const vx = sum.xx - a * a - (sx * sx) / m;
    const vy = sum.yy - b * b - (sy * sy) / m;
    if (!(vx > 0) || !(vy > 0)) continue;
    const without = (sum.xy - a * b - (sx * sy) / m) / Math.sqrt(vx * vy);
    if (Math.abs(without - r) > worst.change) worst = { change: Math.abs(without - r), i, r: without };
  }
  if (worst.change < 0.05 || worst.i < 0) return null;
  const who = points.labels?.[worst.i];
  return `One unusual point makes a difference here. Without ${who ? plainLabel(who) : "it"}, r would be ${index(Math.max(-1, Math.min(1, worst.r)))} instead of ${index(r)}. Find it on the scatterplot before relying on this result.`;
}
