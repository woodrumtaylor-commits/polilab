import type { Category } from "@/lib/stats/types";
import type { MeasurementLevel, Tone } from "@/lib/data/types";

/**
 * Chart colours. Checked with the dataviz palette validator on a white surface:
 * - CATEGORICAL: worst adjacent colour-blind separation 19.5 (target 8), normal-vision 22 (floor 15).
 *   Blue and red are left out on purpose: they belong to the parties.
 * - ORDINAL and the party shades: single hue, monotone lightness, light end at least 2:1 on white.
 * Every chart also carries a legend, direct labels and a table, so colour is never the only cue.
 */
export const SERIES = "#7c3aed";
const CATEGORICAL = ["#7c3aed", "#0f766e", "#f2a600", "#b45309", "#ee7fac", "#4d7c0f"];
export const OTHER = "#94a3b8";
const ORDINAL = ["#b39dfb", "#9b7cf8", "#8456f2", "#6d34dc", "#5823b8", "#431a8c", "#2b0f5e"];

const PARTY: Record<Tone, { base: string; shades: string[] }> = {
  dem: { base: "#2563eb", shades: ["#1e3a8a", "#2563eb", "#7cb0fb"] },
  rep: { base: "#dc2626", shades: ["#7f1d1d", "#dc2626", "#f58a8a"] },
  ind: { base: "#7c8594", shades: ["#5b6472", "#7c8594", "#a3abb8"] },
};

export const INK = {
  primary: "#0f172a",
  secondary: "#475569",
  muted: "#64748b",
  grid: "#e2e8f0",
  axis: "#cbd5e1",
  surface: "#ffffff",
};

/** Colours that fold a long list of categories into. */
export const MAX_SERIES = 6;

/** One colour per category, stable for a variable whatever else is on screen. */
export function categoryColors(categories: Category[], level: MeasurementLevel): string[] {
  if (categories.some((category) => category.tone)) return partyColors(categories);
  if (level !== "nominal" && categories.length > 1) {
    return categories.map((_, i) => sampleRamp(ORDINAL, i, categories.length));
  }
  return categories.map((_, i) => CATEGORICAL[i] ?? OTHER);
}

function partyColors(categories: Category[]): string[] {
  const byTone = new Map<Tone, number[]>();
  categories.forEach((category, i) => {
    if (category.tone) byTone.set(category.tone, [...(byTone.get(category.tone) ?? []), i]);
  });
  const others = ["#7c3aed", "#f2a600", "#4d7c0f"];
  let nextOther = 0;
  return categories.map((category, i) => {
    if (!category.tone) return others[nextOther++] ?? OTHER;
    const { base, shades } = PARTY[category.tone];
    const group = byTone.get(category.tone)!;
    if (group.length === 1) return base;
    // Strong partisans sit at the outer end of the scale and get the darkest shade.
    const position = group.indexOf(i);
    const outerFirst = group[0] < categories.length / 2;
    const rank = outerFirst ? position : group.length - 1 - position;
    return group.length === 2 ? shades[rank === 0 ? 1 : 2] : (shades[rank] ?? shades[2]);
  });
}

/** Spreads n steps over a ramp, using its middle for short scales so neither end is extreme. */
function sampleRamp(ramp: string[], i: number, n: number): string {
  if (n === 2) return [ramp[0], ramp[4]][i];
  const last = n <= 3 ? ramp.length - 2 : ramp.length - 1;
  return ramp[Math.min(ramp.length - 1, Math.round((i * last) / (n - 1)))];
}

/** Text colour that reads on a filled mark. */
export function inkOn(fill: string): string {
  const channel = (offset: number) => {
    const value = parseInt(fill.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
  return luminance > 0.24 ? "#0b0b0b" : "#ffffff";
}
