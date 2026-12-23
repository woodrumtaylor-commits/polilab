/** Explains p-values in words. The cutoff is the conventional .05. */
import type { Names } from "./names";
import { bold, oddsOfChance, pText, sentences } from "./text";

export const ALPHA = 0.05;
export const isSignificant = (p: number | null | undefined): p is number => p != null && p < ALPHA;

interface ChanceInput {
  p: number;
  /** What was tested, completing "If the population really had ...": "no relationship between A and B". */
  nothing: string;
  /** What would turn up by chance, plural: "differences at least this large". */
  pattern: string;
}

/** The p-value in words, what it suggests, and (when not significant) what it does not mean. */
export function explainChance({ p, nothing, pattern }: ChanceInput, names: Names): string {
  const setting = names.unit.survey ? `the population really had ${nothing}` : `there were really ${nothing} and only chance were at work`;
  const first = `If ${setting}, ${pattern} would turn up by chance ${oddsOfChance(p)} (${bold(pText(p))}).`;
  return sentences(first, verdict(p), p >= ALPHA && notProof(names));
}

function verdict(p: number): string {
  if (p < 0.01) return "Chance alone is therefore a poor explanation, and the result is called statistically significant.";
  if (p < ALPHA) return "That is below the usual cutoff of .05, so the result is called statistically significant, though chance is not a far-fetched explanation.";
  if (p < 0.1) return "That is above the usual cutoff of .05, so the result is not statistically significant: chance remains a plausible explanation.";
  return "That is not rare, so chance is a plausible explanation, and the result is not statistically significant.";
}

const notProof = (names: Names) =>
  `This does not prove that there is no relationship. It means that ${names.unit.survey ? "this survey" : "this dataset"} does not give clear evidence of one.`;
