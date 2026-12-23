/** What a student typed in a number box. `value` is null when it is empty or cannot be read as a number. */
export interface TypedNumber {
  value: number | null;
  /** Why it cannot be read, as a sentence for the student. Absent when it is fine or empty. */
  problem?: string;
}

const PROBLEM = "Type just a number, like 45.3.";

/**
 * Reads a number the way students write them: "45.3", "45.3%", "1,234", ".52", "$1,200", "−3" (typographic minus),
 * "12 points" when the question's unit is "points".
 */
export function parseTypedNumber(raw: string, unit?: string): TypedNumber {
  let text = raw.trim().replace(/[\u2212\u2012-\u2014]/g, "-").replace(/\s+/g, " ");
  if (text === "") return { value: null };
  if (unit && text.toLowerCase().endsWith(unit.trim().toLowerCase())) text = text.slice(0, text.length - unit.trim().length).trim();
  text = text
    .replace(/\s*(%|percent)$/i, "")
    .replace(/^([+-]?)\s*\$\s*/, "$1")
    .replace(/^([+-]) /, "$1");

  if (/^[+-]?\d+,\d+$/.test(text) && !/^[+-]?\d{1,3},\d{3}$/.test(text)) {
    return { value: null, problem: "Use a point for decimals, like 45.3." };
  }
  if (/^[+-]?\d{1,3}(,\d{3})+(\.\d*)?$/.test(text)) text = text.replaceAll(",", "");
  if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(text)) return { value: null, problem: PROBLEM };
  const value = Number(text);
  return Number.isFinite(value) ? { value: value === 0 ? 0 : value } : { value: null, problem: PROBLEM };
}

/** "Round to 1 decimal place." */
export function roundingNote(decimals: number | undefined): string | null {
  if (decimals === undefined) return null;
  if (decimals === 0) return "Answer with a whole number.";
  return `Round to ${decimals} decimal place${decimals === 1 ? "" : "s"}.`;
}

/** A number for reading, with thousands separators and no rounding surprises. */
export function formatNumber(value: number): string {
  return value !== 0 && Math.abs(value) < 1e-6 ? String(value) : value.toLocaleString("en-US", { maximumFractionDigits: 10 });
}

export function withUnit(value: number, unit?: string): string {
  if (!unit) return formatNumber(value);
  return unit === "%" ? `${formatNumber(value)}%` : `${formatNumber(value)} ${unit}`;
}
