/** Choosing which groups to compare, and describing a trend across ordered groups. */
import type { Category, VarRef } from "@/lib/stats/types";
import { SMALL_GROUP } from "./cautions";

/**
 * The pair of groups an instructor would point to first, as positions in `categories`:
 *   1. two groups: those two;
 *   2. Democrats and Republicans, when each is a single category;
 *   3. an ordered variable: its lowest and highest categories;
 *   4. otherwise null: the caller looks for the widest gap.
 * Categories with fewer than 30 cases are passed over when at least two larger ones exist.
 */
export function conventionalPair(categories: Category[], sizes: number[], ref: VarRef): [number, number] | null {
  const candidates = largeEnough(sizes);
  if (candidates.length === 2) return [candidates[0], candidates[1]];
  const dem = candidates.filter((i) => categories[i].tone === "dem");
  const rep = candidates.filter((i) => categories[i].tone === "rep");
  if (dem.length === 1 && rep.length === 1) return [dem[0], rep[0]];
  if (isOrdered(ref)) return [candidates[0], candidates[candidates.length - 1]];
  return null;
}

export const isOrdered = (ref: VarRef) => ref.level !== "nominal";

/** Positions of groups with at least 30 cases, or of all groups when fewer than two are that large. */
export function largeEnough(sizes: number[]): number[] {
  const all = sizes.map((_, i) => i);
  const large = all.filter((i) => sizes[i] >= SMALL_GROUP);
  return large.length >= 2 ? large : all;
}

/** True when some other gap is so much wider that the conventional pair would miss the story. */
export const missesTheStory = (featured: number, widest: number, minimum: number) => widest - featured >= minimum && widest > 1.5 * featured;

export type Trend = "rises" | "falls" | "mostly rises" | "mostly falls" | "level" | "uneven";

/**
 * Shape of a series across ordered categories. `tolerance` is the largest step that counts as standing still.
 * "mostly": every step against the direction is within the tolerance.
 */
export function trendOf(values: number[], tolerance: number): Trend {
  const steps = values.slice(1).map((value, i) => value - values[i]);
  const spread = Math.max(...values) - Math.min(...values);
  if (spread <= tolerance) return "level";
  if (steps.every((step) => step > tolerance / 4)) return "rises";
  if (steps.every((step) => step < -tolerance / 4)) return "falls";
  const net = values[values.length - 1] - values[0];
  if (net > tolerance && steps.every((step) => step >= -tolerance)) return "mostly rises";
  if (net < -tolerance && steps.every((step) => step <= tolerance)) return "mostly falls";
  return "uneven";
}

/** `significant` keeps the sentence from presenting a chance pattern as real. */
export function trendSentence(trend: Trend, subject: string, axis: string, [first, last]: [string, string], series: string, significant: boolean): string {
  const span = `from ${first} to ${last}`;
  switch (trend) {
    case "rises":
    case "falls":
      return `${subject} ${trend === "rises" ? "rose" : "fell"} at every step of ${axis} ${span}: ${series}.${significant ? "" : " Even so, chance could produce a pattern like this."}`;
    case "mostly rises":
    case "mostly falls":
      return `${subject} generally ${trend === "mostly rises" ? "rose" : "fell"} across ${axis}, though not at every step. In order ${span}, the figures are ${series}.`;
    case "level":
      return `${subject} hardly changed across the categories of ${axis}. In order ${span}, the figures are ${series}.`;
    case "uneven":
      return `${subject} did not move steadily in one direction across ${axis}. In order ${span}, the figures are ${series}.`;
  }
}
