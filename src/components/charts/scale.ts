export function linear([d0, d1]: [number, number], [r0, r1]: [number, number]) {
  const span = d1 - d0 || 1;
  return (value: number) => r0 + ((value - d0) / span) * (r1 - r0);
}

/** Round tick values covering a range (1, 2, 2.5 or 5 times a power of ten). */
export function ticks(min: number, max: number, target = 5): number[] {
  if (!(max > min)) return [min];
  const raw = (max - min) / target;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw * 0.999) ?? 10 * power;
  const out: number[] = [];
  for (let i = Math.ceil(min / step - 1e-9); i * step <= max + step * 1e-9; i++) out.push(Number((i * step).toPrecision(12)));
  return out;
}

/** Extends a range outwards to round tick values. */
export function niceDomain(min: number, max: number, target = 5): [number, number] {
  if (!(max > min)) return [min - 1, max + 1];
  const list = ticks(min, max, target);
  const step = list.length > 1 ? list[1] - list[0] : max - min;
  return [Math.floor(min / step + 1e-9) * step, Math.ceil(max / step - 1e-9) * step];
}

export function tickLabel(value: number): string {
  return value.toLocaleString("en-US", { maximumFractionDigits: 3 }).replace("-", "\u2212");
}

const LOG_STEPS = [0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];

/** Tick values for an odds-ratio axis, always including 1. */
export function logTicks(min: number, max: number, target = 7): number[] {
  const inside = LOG_STEPS.filter((value) => value >= min * 0.999 && value <= max * 1.001);
  if (inside.length <= 3) {
    // A narrow range needs finer steps than 1-2-5.
    const fine = [0.25, 0.4, 0.5, 0.6, 0.8, 1, 1.25, 1.5, 2, 2.5, 3, 4, 5].filter((value) => value >= min && value <= max);
    const wide = fine.filter((value) => [0.25, 0.5, 1, 2, 3, 4].includes(value));
    return max / min < 2.5 && fine.length <= target ? fine : wide.length > inside.length ? wide : inside;
  }
  if (inside.length <= target) return inside;
  const powers = inside.filter((value) => Math.abs(Math.log10(value) - Math.round(Math.log10(value))) < 1e-9);
  return powers.length >= 3 ? powers : inside.filter((value) => value === 1 || LOG_STEPS.indexOf(value) % 2 === 1);
}
