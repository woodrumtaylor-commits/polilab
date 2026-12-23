/** Wording for slopes: "for each additional year of age, the average thermometer score is 0.4 degrees higher". */
import type { Dataset } from "@/lib/data/dataset";
import type { VarRef } from "@/lib/stats/types";
import { isZeroOne, measureOf, oneCategory, oneMore, rangeOf, type Names } from "./names";
import { sensible } from "./text";

export interface Outcome {
  /** "average *Feeling thermometer*" or "the share who voted". */
  subject: string;
  share: boolean;
  /** An absolute amount with its unit. */
  amount(value: number): string;
  /** "0.40 degrees higher", "3.1 percentage points lower". */
  shift(value: number): string;
}

export function outcomeWords(ref: VarRef, dataset: Dataset, names: Names): Outcome {
  const share = isZeroOne(ref, dataset);
  const measure = measureOf(ref, dataset);
  const range = rangeOf(ref, dataset);
  const coarse = share || (range !== null && range.max - range.min >= 50);
  const amount = (value: number) => (share ? `${sensible(100 * Math.abs(value), true)} percentage points` : measure.gap(sensible(Math.abs(value), coarse)));
  return {
    subject: share ? `the share who ${names.did(oneCategory(ref, dataset), ref)}` : `average ${names.variable(ref)}`,
    share,
    amount,
    shift: (value) => (value === 0 ? "no different" : `${amount(value)} ${value > 0 ? "higher" : "lower"}`),
  };
}

/** A larger step that is easier to picture for wide-ranging variables: 10 years, 1,000 dollars. Null if 1 is fine. */
export function largerStep(ref: VarRef, dataset: Dataset): number | null {
  if (ref.level !== "interval") return null;
  const range = rangeOf(ref, dataset);
  if (!range) return null;
  const step = 10 ** Math.floor(Math.log10((range.max - range.min) / 2));
  return step >= 10 ? step : null;
}

/** "for each additional year of *Age*". */
export const perStep = (ref: VarRef, dataset: Dataset, names: Names, step = 1) => `for ${oneMore(ref, dataset, names, step)}`;
