/** Number formatting used by tables, charts and technical details (methods-textbook conventions). */

const MINUS = "\u2212";

export function fixed(value: number, digits: number): string {
  if (!Number.isFinite(value)) return "–";
  let text = Math.abs(value).toFixed(digits);
  if (Math.abs(value) >= 10000) {
    text = Math.abs(value).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  }
  const isZero = Number(text.replace(/,/g, "")) === 0;
  return value < 0 && !isZero ? `${MINUS}${text}` : text;
}

export const pct = (value: number, digits = 1) => `${fixed(value, digits)}%`;
export const num = (value: number) => fixed(value, 2);
export const count = (value: number) => Math.round(value).toLocaleString("en-US");

/** Two decimals, or more when the value is small enough that two would hide it. */
export function coef(value: number): string {
  if (!Number.isFinite(value)) return "–";
  const size = Math.abs(value);
  if (size === 0) return "0.00";
  if (size < 0.0000005) return value < 0 ? `${MINUS}0.000` : "0.000";
  if (size < 0.0095) return fixed(value, 1 - Math.floor(Math.log10(size)));
  if (size < 0.1) return fixed(value, 3);
  return fixed(value, 2);
}

/** Odds ratios can be enormous when categories separate cleanly. */
export function ratio(value: number): string {
  if (!Number.isFinite(value) || value > 9999) return "> 9,999";
  if (value < 0.01) return "< 0.01";
  return fixed(value, 2);
}

/** "< .001", ".034": no leading zero, as in most political-science journals. */
export function pValue(p: number): string {
  if (!Number.isFinite(p)) return "–";
  if (p < 0.001) return "< .001";
  if (p > 0.999) return "> .999";
  return p.toFixed(3).replace(/^0/, "");
}

export function pStatement(p: number): string {
  const text = pValue(p);
  return /^[<>]/.test(text) ? `p ${text}` : `p = ${text}`;
}

export function stars(p: number): string {
  if (p < 0.001) return "***";
  if (p < 0.01) return "**";
  if (p < 0.05) return "*";
  return "";
}

/** Degrees of freedom: whole numbers stay whole, Welch / Rao–Scott ones get one decimal. */
export function df(value: number): string {
  return Math.abs(value - Math.round(value)) < 1e-6 ? count(value) : fixed(value, 1);
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${count(n)} ${n === 1 ? one : many}`;
}
