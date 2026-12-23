/**
 * Wording and number helpers shared by every reading.
 *
 * Variable names and category labels come from the dataset and may contain anything, including Markdown
 * characters. While a reading is being built they are wrapped in control characters; `toMarkdown` and
 * `toPlain` turn the finished sentence into its final form.
 */

const VAR_OPEN = "\u0001";
const VAR_CLOSE = "\u0002";
const LABEL_OPEN = "\u0003";
const LABEL_CLOSE = "\u0004";
const MINUS = "\u2212";

const tidy = (text: string) =>
  text
    .replace(/[\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Shortens a long label at a word boundary. */
export function shorten(text: string, limit = 80): string {
  const clean = tidy(text);
  if (clean.length <= limit) return clean;
  const cut = clean.slice(0, limit - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > limit / 2 ? cut.slice(0, space) : cut).replace(/[\s,;:.(]+$/, "")}…`;
}

/** A variable name: italic in details, quoted in headlines when it needs a boundary. */
export const variableToken = (label: string) => `${VAR_OPEN}${shorten(label)}${VAR_CLOSE}`;
/** A category label in quotation marks. */
export const quoted = (label: string) => `"${LABEL_OPEN}${shorten(label, 60).replace(/"/g, "'")}${LABEL_CLOSE}"`;

/** A category label without quotation marks (still protected from Markdown). */
export const plainLabel = (label: string) => `${LABEL_OPEN}${shorten(label, 60)}${LABEL_CLOSE}`;

const escapeMarkdown = (text: string) => text.replace(/[\\`*_~[\]<>|&]/g, "\\$&");

/** "people at 5 on *X* ... people at 0 on *X*": names the variable only the first time in each paragraph. */
export function dropRepeats(text: string): string {
  const seen = new Set<string>();
  return text.replace(/( at [^\u0001-\u0004]{1,24}?) on (\u0001[^\u0002]*\u0002)/g, (whole, value: string, variable: string) => {
    if (seen.has(variable)) return value;
    seen.add(variable);
    return whole;
  });
}

export function toMarkdown(text: string): string {
  return text
    .replace(/\u0001([^\u0002]*)\u0002/g, (_, label: string) => `*${escapeMarkdown(label)}*`)
    .replace(/\u0003([^\u0004]*)\u0004/g, (_, label: string) => escapeMarkdown(label));
}

export function toPlain(text: string): string {
  return text
    .replace(/\*\*/g, "")
    .replace(/\u0001([^\u0002]*)\u0002/g, (_, label: string) =>
      label.split(" ").length > 3 || /[^\p{L}\p{N} '’-]/u.test(label) ? `"${label.replace(/"/g, "'")}"` : label,
    )
    .replace(/\u0003([^\u0004]*)\u0004/g, "$1");
}

/** Upper-cases the first letter of a sentence, looking past a bold marker. */
export const capitalize = (text: string) => text.replace(/^(\**)(\p{Ll})/u, (_, stars: string, c: string) => stars + c.toUpperCase());

export const bold = (text: string) => `**${text}**`;

/** Joins sentences, skipping the ones that do not apply. */
export const sentences = (...parts: (string | false | null | undefined)[]) =>
  parts.filter((part): part is string => Boolean(part)).map(capitalize).join(" ");

/** "a", "a and b", "a, b, and c". */
export function list(items: string[], conjunction = "and"): string {
  if (items.length <= 1) return items[0] ?? "";
  if (items.length === 2) return `${items[0]} ${conjunction} ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, ${conjunction} ${items[items.length - 1]}`;
}

/** A list cut to `limit` items: "a, b, and 3 others". */
export function shortList(items: string[], limit = 4): string {
  if (items.length <= limit + 1) return list(items);
  return list([...items.slice(0, limit), `${items.length - limit} others`]);
}

const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
export const countWord = (n: number) => WORDS[n] ?? count(n);
export const count = (n: number) => Math.round(n).toLocaleString("en-US");
export const plural = (n: number, one: string, many = `${one}s`) => `${count(n)} ${n === 1 ? one : many}`;

/** "a" or "an" before a number written in digits: an 8, an 11, an 18, an 85, a 5. */
export const article = (number: string) => (/^(8|11(?!\d)|18(?!\d))/.test(number) ? "an" : "a");

/* --------------------------------------------------------------- numbers */

/** Fixed decimals, thousands separators and a true minus sign; never "-0". */
export function fixed(value: number, digits: number): string {
  const size = Math.abs(value).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return value < 0 && /[1-9]/.test(size) ? `${MINUS}${size}` : size;
}

const roundTo = (value: number, digits: number) => Number(value.toFixed(digits));

/** Decimals that suit a variable with this standard deviation. */
export function decimalsFor(sd: number): number {
  if (!(sd > 0)) return 2;
  if (sd >= 1000) return 0;
  if (sd >= 5) return 1;
  if (sd >= 0.5) return 2;
  return Math.min(6, 2 - Math.floor(Math.log10(sd * 2)));
}

/** A coefficient or gap: two or three significant figures. `coarse` suits outcomes with a wide range (0 to 100). */
export function sensible(value: number, coarse = false): string {
  const size = Math.abs(value);
  if (coarse && size >= 1 && size < 1000) return fixed(value, 1);
  if (size === 0) return "0";
  if (size >= 1000) return fixed(value, 0);
  if (size >= 10) return fixed(value, 1);
  if (size >= 0.1) return fixed(value, 2);
  if (size < 1e-6) return value < 0 ? `just below 0` : `just above 0`;
  return fixed(value, 1 - Math.floor(Math.log10(size)));
}

/** A share in running prose: whole number, except where that would read as none or all. */
export function percent(value: number): string {
  if (value > 0 && value < 0.5) return value < 0.1 ? "less than 0.1%" : `${fixed(value, 1)}%`;
  if (value < 100 && value >= 99.5) return value >= 99.95 ? "more than 99.9%" : `${fixed(value, 1)}%`;
  return `${fixed(value, 0)}%`;
}

/**
 * Two numbers and the gap between them, rounded so that a reader who subtracts the printed numbers gets the
 * printed gap. Starts at `digits` decimals and adds up to two when rounding would hide the gap or distort it
 * by more than `tolerance` (a share of its size).
 */
export function roundedPair(a: number, b: number, digits: number, tolerance = 0.03): { digits: number; a: number; b: number; gap: number } {
  for (let d = digits; ; d++) {
    const x = roundTo(a, d);
    const y = roundTo(b, d);
    const gap = roundTo(Math.abs(x - y), d);
    const error = Math.abs(gap - Math.abs(a - b));
    const honest = (gap === roundTo(Math.abs(a - b), d) || error <= tolerance * Math.abs(a - b)) && (gap > 0 || error < 0.05 * 10 ** -digits);
    if (honest || d === digits + 2) return { digits: d, a: x, b: y, gap };
  }
}

export interface PercentPair {
  a: string;
  b: string;
  /** Printed gap in percentage points, always positive. */
  gap: number;
  /** "15 percentage points", "1 percentage point". */
  gapText: string;
}

export function percentPair(a: number, b: number): PercentPair {
  // Shares that would round to 0% or 100% keep a decimal.
  const extreme = [a, b].some((v) => (v > 0 && v < 0.5) || (v < 100 && v >= 99.5));
  let pair = roundedPair(a, b, extreme ? 1 : 0, 0);
  if (pair.digits > 1) pair = { digits: 1, a: roundTo(a, 1), b: roundTo(b, 1), gap: roundTo(Math.abs(roundTo(a, 1) - roundTo(b, 1)), 1) };
  return {
    a: `${fixed(pair.a, pair.digits)}%`,
    b: `${fixed(pair.b, pair.digits)}%`,
    gap: pair.gap,
    gapText: points(pair.gap),
  };
}

/** A size in percentage points: whole number, or one decimal when small or given with decimals. */
export function points(value: number): string {
  const size = Math.abs(value);
  const text = size > 0 && size < 0.05 ? "less than 0.1" : fixed(size, Number.isInteger(size) ? 0 : 1);
  return `${text} percentage ${text === "1" ? "point" : "points"}`;
}

/** Rounds a gap for prose: whole points when at least 2, otherwise one decimal. */
export const roundPoints = (value: number) => (Math.abs(value) >= 2 ? Math.round(value) : roundTo(value, 1));

/** "p < .001", "p = .034", "p = .27". Three decimals where two would blur the .05 line. */
export function pText(p: number): string {
  if (!(p >= 0.001)) return "p < .001";
  if (p > 0.99) return "p > .99";
  let digits = p < 0.01 || (p >= 0.045 && p < 0.055) ? 3 : 2;
  while (digits < 6 && Number(p.toFixed(digits)) === 0.05 && p !== 0.05) digits++;
  return `p = ${p.toFixed(digits).replace(/^0/, "")}`;
}

/** How often chance alone would do it: "less than 1 time in 1,000", "about 3 times in 100". */
export function oddsOfChance(p: number): string {
  if (!(p >= 0.001)) return "less than 1 time in 1,000";
  if (p > 0.99) return "more than 99 times in 100";
  const base = p < 0.0095 ? 1000 : 100;
  const times = Math.round(p * base);
  if (base === 100 && times === 5 && Math.abs(p - 0.05) > 1e-9) return `just ${p < 0.05 ? "under" : "over"} 5 times in 100`;
  return `about ${times} ${times === 1 ? "time" : "times"} in ${count(base)}`;
}
