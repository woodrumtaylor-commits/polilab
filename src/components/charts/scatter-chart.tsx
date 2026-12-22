"use client";

import type { Dataset } from "@/lib/data/dataset";
import type { CorrelationResult, ScatterPoints } from "@/lib/stats/types";
import { count, fixed, num, pct } from "@/components/workspace/format";
import { ChartFrame, type ChartLayout, type Hit } from "./chart-frame";
import { Label } from "./marks";
import { INK, SERIES } from "./palette";
import { linear, tickLabel, ticks } from "./scale";
import { textWidth, wrapText } from "./text";

type Drawn =
  | { mode: "cells"; cells: { x: number; y: number; n: number; percent?: number }[] }
  | Exclude<ScatterPoints, { mode: "cells" }>;

/**
 * Dots that would pile up exactly on top of each other hide how many there are, so unlabelled points
 * with few distinct positions are counted into bubbles.
 */
export function drawnPoints(points: ScatterPoints): Drawn {
  if (points.mode === "cells" || (points.mode === "raw" && points.labels)) return points;
  const cells = new Map<string, { x: number; y: number; n: number }>();
  points.x.forEach((x, i) => {
    const key = `${x},${points.y[i]}`;
    const cell = cells.get(key);
    if (cell) cell.n++;
    else cells.set(key, { x, y: points.y[i], n: 1 });
  });
  return cells.size <= 500 && cells.size * 3 < points.x.length ? { mode: "cells", cells: [...cells.values()] } : points;
}

/** Scatterplot (or bubbles for coded scales) with the least-squares line. */
export function ScatterChart({ result, dataset }: { result: CorrelationResult; dataset: Dataset }) {
  const { line } = result;
  const points = drawnPoints(result.points);
  const xs = points.mode === "cells" ? points.cells.map((cell) => cell.x) : points.x;
  const ys = points.mode === "cells" ? points.cells.map((cell) => cell.y) : points.y;
  const xDomain = padded(xs, points.mode === "cells");
  const yDomain = padded(ys, points.mode === "cells");
  const xLabels = dataset.variable(result.x.name).values;
  const yLabels = dataset.variable(result.y.name).values;

  const layout = (width: number): ChartLayout => {
    const wide = width >= 520;
    const yCoded = wide && yLabels && yLabels.length <= 7 ? yLabels : undefined;
    const yTicks = yCoded ? yCoded.map((value) => value.code) : yLabels ? codes(yLabels) : (shortScale(ys) ?? ticks(yDomain[0], yDomain[1], 5).filter((t) => within(t, yDomain)));
    const yText = yTicks.map((tick) => yCoded?.find((value) => value.code === tick)?.label ?? tickLabel(tick));
    const left = Math.min(Math.max(...yText.map((text) => textWidth(text, 11))), 120) + 36;
    const right = width - 14;
    const top = 10;
    const bottom = top + Math.min(420, Math.max(260, width * 0.55));
    const x = linear(xDomain, [left, right]);
    const y = linear(yDomain, [bottom, top]);
    const xCoded = xLabels && xLabels.length <= 7 && (right - left) / xLabels.length >= 64 ? xLabels : undefined;
    const xTicks = xCoded ? xCoded.map((value) => value.code) : xLabels ? codes(xLabels) : (shortScale(xs) ?? ticks(xDomain[0], xDomain[1], wide ? 7 : 4).filter((t) => within(t, xDomain)));
    const band = xCoded ? (right - left) / xCoded.length - 8 : 0;
    const xLines = xTicks.map((tick) => {
      const label = xCoded?.find((value) => value.code === tick)?.label;
      return label ? wrapText(label, band, 2, 11) : [tickLabel(tick)];
    });
    const labelRows = Math.max(...xLines.map((lines) => lines.length));
    const axisTitleY = bottom + 10 + labelRows * 14;
    const segment = clipLine(line.intercept, line.slope, [Math.min(...xs), Math.max(...xs)], yDomain);

    const hits: Hit[] = [];
    let marks: React.ReactNode;
    if (points.mode === "cells") {
      const size = (cell: { n: number; percent?: number }) => cell.percent ?? cell.n;
      const biggest = Math.max(...points.cells.map(size));
      const gap = Math.min(spacing(xs, x), spacing(ys, y));
      const maxRadius = Math.min(30, Math.max(6, gap * 0.48));
      const cells = [...points.cells].sort((a, b) => size(b) - size(a));
      marks = cells.map((cell) => {
        const r = Math.max(2, maxRadius * Math.sqrt(size(cell) / biggest));
        const reach = Math.max(r, 8);
        hits.push({
          x: x(cell.x) - reach,
          y: y(cell.y) - reach,
          width: reach * 2,
          height: reach * 2,
          radius: reach + 2,
          title: "Respondents at this point",
          rows: [
            ...(cell.percent !== undefined ? [{ label: "Share of everyone", value: pct(cell.percent), color: SERIES }] : []),
            { label: result.points.mode === "sample" ? "Respondents in the sample" : "Respondents", value: count(cell.n) },
            { label: result.x.label, value: labelled(xLabels, cell.x) },
            { label: result.y.label, value: labelled(yLabels, cell.y) },
          ],
        });
        return <circle key={`${cell.x},${cell.y}`} cx={x(cell.x)} cy={y(cell.y)} r={r} fill={SERIES} fillOpacity={0.55} />;
      });
    } else {
      const dense = points.x.length > 200;
      const r = dense ? 3 : 4.5;
      marks = points.x.map((value, i) => {
        const cx = x(value);
        const cy = y(points.y[i]);
        const rowLabel = points.mode === "raw" ? points.labels?.[i] : undefined;
        hits.push({
          x: cx - 6,
          y: cy - 6,
          width: 12,
          height: 12,
          radius: 7,
          title: rowLabel ?? "One respondent",
          rows: [
            { label: result.x.label, value: labelled(xLabels, value) },
            { label: result.y.label, value: labelled(yLabels, points.y[i]) },
          ],
        });
        return (
          <circle
            key={i}
            cx={cx}
            cy={cy}
            r={r}
            fill={SERIES}
            fillOpacity={dense ? 0.3 : 0.85}
            stroke={dense ? undefined : INK.surface}
            strokeWidth={dense ? undefined : 1.5}
          />
        );
      });
    }

    return {
      height: axisTitleY + 24,
      hits,
      body: (
        <>
          {yTicks.map((tick, i) => (
            <g key={tick}>
              <path d={`M${left},${Math.round(y(tick)) + 0.5}H${right}`} stroke={INK.grid} />
              <Label x={left - 8} y={y(tick)} lines={wrapText(yText[i], 120, 2, 11)} full={yText[i]} size={11} anchor="end" middle fill={INK.muted} />
            </g>
          ))}
          {xTicks.map((tick, i) => (
            <g key={tick}>
              <path d={`M${Math.round(x(tick)) + 0.5},${top}V${bottom}`} stroke={INK.grid} />
              <Label x={x(tick)} y={bottom + 6} lines={xLines[i]} full={labelled(xLabels, tick)} size={11} anchor="middle" fill={INK.muted} />
            </g>
          ))}
          <path d={`M${left},${top}V${bottom}H${right}`} stroke={INK.axis} fill="none" />
          {marks}
          {segment ? (
            <>
              <path d={linePath(segment, x, y)} stroke={INK.surface} strokeWidth={5} strokeLinecap="round" />
              <path d={linePath(segment, x, y)} stroke={INK.primary} strokeWidth={2} strokeLinecap="round" />
            </>
          ) : null}
          <text x={(left + right) / 2} y={axisTitleY + 14} fontSize={12} fontWeight={500} textAnchor="middle" fill={INK.secondary}>
            {wrapText(result.x.label, right - left, 1, 12, 500)[0]}
          </text>
          <text transform={`translate(12 ${(top + bottom) / 2}) rotate(-90)`} fontSize={12} fontWeight={500} textAnchor="middle" fill={INK.secondary}>
            {wrapText(result.y.label, bottom - top, 1, 12, 500)[0]}
          </text>
        </>
      ),
    };
  };

  return (
    <ChartFrame
      nearest
      name={`Scatterplot of ${result.y.label} by ${result.x.label}`}
      description={`Correlation r = ${num(result.r)}. The fitted line ${line.slope >= 0 ? "rises" : "falls"} by ${fixed(Math.abs(line.slope), 3)} on ${result.y.label} for each one-unit increase in ${result.x.label}.`}
      layout={layout}
    />
  );
}

type Values = { code: number; label: string }[] | undefined;

function labelled(values: Values, value: number): string {
  return values?.find((entry) => entry.code === value)?.label ?? tickLabel(Math.round(value * 100) / 100);
}

/** Codes to tick when the labels do not fit: all of a short scale, every other one of a long scale. */
function codes(values: { code: number }[]): number[] {
  const step = Math.ceil(values.length / 8);
  return values.filter((_, i) => i % step === 0).map((value) => value.code);
}

/** Every value of a scale with up to eight steps, so each one gets its own tick. */
function shortScale(values: number[]): number[] | null {
  const distinct = new Set<number>();
  for (const value of values) {
    distinct.add(value);
    if (distinct.size > 8) return null;
  }
  return [...distinct].sort((a, b) => a - b);
}

const within = (value: number, [lo, hi]: [number, number]) => value >= lo && value <= hi;

function padded(values: number[], cells: boolean): [number, number] {
  let min = Infinity;
  let max = -Infinity;
  for (const value of values) {
    if (value < min) min = value;
    if (value > max) max = value;
  }
  const distinct = cells ? new Set(values).size : 0;
  const pad = distinct > 1 ? ((max - min) / (distinct - 1)) * 0.55 : (max - min) * 0.04 || 1;
  return [min - pad, max + pad];
}

function spacing(values: number[], scale: (value: number) => number): number {
  const sorted = [...new Set(values)].sort((a, b) => a - b);
  let gap = Infinity;
  for (let i = 1; i < sorted.length; i++) gap = Math.min(gap, Math.abs(scale(sorted[i]) - scale(sorted[i - 1])));
  return gap === Infinity ? 60 : gap;
}

type Segment = [number, number, number, number];

/** The part of y = a + bx inside the plot, over the observed range of x. */
function clipLine(a: number, b: number, [x0, x1]: [number, number], [y0, y1]: [number, number]): Segment | null {
  let from = x0;
  let to = x1;
  if (b !== 0) {
    const [lo, hi] = [(y0 - a) / b, (y1 - a) / b].sort((p, q) => p - q);
    from = Math.max(from, lo);
    to = Math.min(to, hi);
  } else if (a < y0 || a > y1) return null;
  return from < to ? [from, a + b * from, to, a + b * to] : null;
}

function linePath([ax, ay, bx, by]: Segment, x: (v: number) => number, y: (v: number) => number): string {
  return `M${x(ax)},${y(ay)}L${x(bx)},${y(by)}`;
}
