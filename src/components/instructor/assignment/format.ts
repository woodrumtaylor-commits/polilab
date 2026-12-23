import type { AnswerKey, QuestionType } from "@/lib/assignments/types";

/** Up to two decimals, without trailing zeros: 4, 2.5, 3.33. */
export function formatNumber(value: number): string {
  return value.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

/** A correct or submitted value exactly as stored: 1500, 0.00042. */
export function formatExact(value: number): string {
  return value.toLocaleString("en-US", { maximumSignificantDigits: 15 });
}

export function formatPercent(value: number | null): string {
  return value === null ? "–" : `${Math.round(value)}%`;
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${formatNumber(count)} ${count === 1 ? one : many}`;
}

export const TYPE_LABELS: Record<QuestionType, string> = {
  numeric: "Number",
  choice: "Multiple choice",
  analysis: "Analysis",
  text: "Written answer",
};

/** "45.3, plus or minus 0.1" or "exactly 1,500". */
export function describeNumericKey(key: Pick<Extract<AnswerKey, { type: "numeric" }>, "value" | "tolerance">, unit?: string): string {
  const value = `${formatExact(key.value)}${unit ? (unit === "%" ? "%" : ` ${unit}`) : ""}`;
  return key.tolerance > 0 ? `${value}, plus or minus ${formatExact(key.tolerance)}` : `exactly ${value}`;
}

/** First words of a Markdown prompt as plain text, for lists. */
export function promptPreview(markdown: string): string {
  return markdown
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s*(#{1,6}|>|[-*+]|\d+\.)\s+/gm, "")
    .replace(/(\*\*|__|`|\*)/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
