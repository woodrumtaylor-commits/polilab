/**
 * A number a student is asked to read off the screen: the engine's exact value, the figure a student
 * gets from the screen, and the tolerance that accepts one as the other and nothing sloppier.
 */
import type { AnalysisSpec } from "@/lib/stats/types";

export class LabError extends Error {}

/** Fails the build. Use it to state what has to stay true for a question to have one clear answer. */
export function need(condition: boolean, message: string): asserts condition {
  if (!condition) throw new LabError(message);
}

export interface Reading {
  /** The engine's value (rounded to 6 decimals so the generated file is stable). */
  exact: number;
  /** What a student who follows the prompt types in: the displayed figure, or arithmetic on displayed figures. */
  screen: number;
  /** Decimals the question asks for. */
  decimals: number;
  /** |answer - exact| <= tolerance earns credit. */
  tolerance: number;
  /** As written in explanations, e.g. "65.3%". */
  text: string;
  /** The figures it takes, as printed, each with the analysis the student has to run to see it. */
  shown: { text: string; spec: AnalysisSpec }[];
  toString(): string;
}

/** Reads a number as the workspace prints it: "65.3%", "12,303", ".113", "−0.67". */
export function parseShown(shown: string): number {
  const value = Number(shown.replace(/\u2212/g, "-").replace(/[%,]/g, ""));
  need(Number.isFinite(value), `"${shown}" is not shown as a plain number, so it cannot be asked for.`);
  return value;
}

export const roundTo = (value: number, decimals: number) => Number(value.toFixed(decimals)) + 0;

function make(value: number, screen: number, decimals: number, text: string, shown: Reading["shown"]): Reading {
  need(Number.isFinite(value), `No usable value for "${text}".`);
  const exact = roundTo(value, 6);
  const unit = 10 ** -decimals;
  const half = Number.isInteger(value) && decimals === 0 ? 0 : unit / 2;
  // Arithmetic on displayed figures can land one unit away from the exact answer; both are right.
  const tolerance = Math.max(half, Math.ceil(Math.abs(screen - exact) * 1e6 - 1e-3) / 1e6);
  need(tolerance <= unit * 1.05, `"${text}": ${screen} from the screen is too far from the exact ${exact}. Ask for fewer decimals.`);
  return { exact, screen, decimals, tolerance, text, shown, toString: () => text };
}

/** A figure printed on the screen, asked for exactly as printed (a whole number shown as "40.00" is asked for as 40). */
export function shownReading(value: number, shown: string, spec: AnalysisSpec): Reading {
  if (Number.isInteger(value)) return make(value, value, 0, shown.replace(/\.0+(?=%?$)/, ""), [{ text: shown, spec }]);
  const digits = shown.replace(/[^0-9.]/g, "").split(".")[1] ?? "";
  return make(value, parseShown(shown), digits.length, shown, [{ text: shown, spec }]);
}

/** Arithmetic on readings. `compute` runs once on the exact values and once on the figures on the screen. */
export function derived(inputs: Reading[], compute: (...values: number[]) => number, decimals: number, suffix = ""): Reading {
  const value = compute(...inputs.map((input) => input.exact));
  const screen = roundTo(compute(...inputs.map((input) => input.screen)), decimals);
  const text = `${screen.toFixed(decimals).replace("-", "\u2212")}${suffix}`;
  return make(value, screen, decimals, text, inputs.flatMap((input) => input.shown));
}

/** a minus b, in the units and decimals of the two readings. */
export const gap = (a: Reading, b: Reading) => derived([a, b], (x, y) => x - y, a.decimals);

/** Fails unless a exceeds b by at least `margin`. */
export function above(a: Reading, b: Reading, margin: number): void {
  need(a.exact - b.exact >= margin, `Expected ${a} to exceed ${b} by at least ${margin}.`);
}
