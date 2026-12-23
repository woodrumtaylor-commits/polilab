/**
 * Words for the size of an effect. These are conventions, not laws, and every reading says so.
 *
 *              almost none   very weak   weak        moderate    strong      very strong
 *   |r|, V     < .05         < .10       .10-.29     .30-.49     .50-.69     >= .70       (|r|)
 *                                        .10-.19     .20-.39     .40-.59     >= .60       (Cramér's V)
 *   eta²       < .0025       < .01       .01-.059    .06-.139    .14-.29     >= .30
 */
export type Strength = "almost none" | "very weak" | "weak" | "moderate" | "strong" | "very strong";

const NAMES: Strength[] = ["almost none", "very weak", "weak", "moderate", "strong", "very strong"];
const grade = (value: number, cuts: number[]): Strength => NAMES[cuts.filter((cut) => value >= cut).length];

export const strengthOfR = (r: number) => grade(Math.abs(r), [0.05, 0.1, 0.3, 0.5, 0.7]);
export const strengthOfV = (v: number) => grade(v, [0.05, 0.1, 0.2, 0.4, 0.6]);
export const strengthOfEta = (eta: number) => grade(eta, [0.0025, 0.01, 0.06, 0.14, 0.3]);

/** Small enough that "statistically significant" could mislead. */
export const isSlight = (strength: Strength) => strength === "almost none" || strength === "very weak";

/** "a weak relationship", "almost no relationship". */
export const relationship = (strength: Strength) =>
  strength === "almost none" ? "almost no relationship" : `a ${strength} relationship`;

/** An index between 0 and 1 without its leading zero: ".34"; three decimals when tiny. */
export function index(value: number): string {
  const size = Math.abs(value);
  if (size >= 0.995) return size > 1 - 1e-9 ? (value < 0 ? "\u22121" : "1") : `${value < 0 ? "\u2212" : ""}${size.toFixed(3).replace(/^0/, "")}`;
  if (size < 0.0005) return "0";
  const text = size.toFixed(size < 0.1 ? 3 : 2).replace(/^0/, "");
  return value < 0 ? `\u2212${text}` : text;
}

/** The same for measures that cannot be negative (V, eta-squared, R-squared): never prints a small value as "0". */
export const size01 = (value: number) => (value > 1e-12 && value < 0.0005 ? "less than .001" : index(Math.max(0, value)));

/** A share of variation (0-1) as a percent: "about 9%", "less than 1%". */
export function sharePhrase(share: number): string {
  const value = 100 * share;
  if (value < 1e-9) return "none";
  if (value < 0.1) return "less than 0.1%";
  if (value < 1) return "less than 1%";
  if (value > 99.5) return "nearly all";
  return `about ${Math.round(value)}%`;
}
