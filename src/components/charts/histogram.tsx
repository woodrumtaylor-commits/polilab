"use client";

import type { DescribeResult } from "@/lib/stats/types";
import { count, num, pct } from "@/components/workspace/format";
import { ChartFrame, type ChartLayout } from "./chart-frame";
import { INK, SERIES } from "./palette";
import { linear, niceDomain, tickLabel, ticks } from "./scale";
import { textWidth } from "./text";

/** Distribution of a numeric variable, with the mean marked. */
export function Histogram({ result, unit }: { result: DescribeResult; unit?: string }) {
  const bins = result.histogram ?? [];
  const mean = result.summary?.mean;
  if (bins.length === 0) return null;
  const single = Boolean(result.frequencies) && bins.every((bin) => Number.isInteger((bin.x0 + bin.x1) / 2));
  const unitText = unit ? ` (${unit})` : "";

  const layout = (width: number): ChartLayout => {
    const left = 44;
    const right = width - 12;
    const top = 30;
    const bottom = top + Math.min(280, Math.max(200, width * 0.36));
    const lo = bins[0].x0;
    const hi = bins[bins.length - 1].x1;
    const x = linear([lo, hi], [left, right]);
    const yMax = niceDomain(0, Math.max(...bins.map((bin) => bin.percent)), 4)[1];
    const y = linear([0, yMax], [bottom, top]);
    const xTicks = ticks(lo, hi, Math.max(3, Math.floor(width / 90)));
    const meanText = mean === undefined ? "" : `Mean ${num(mean)}`;
    const meanX = mean === undefined ? 0 : x(mean);
    const half = textWidth(meanText, 12, 600) / 2;
    return {
      height: bottom + 44,
      body: (
        <>
          {ticks(0, yMax, 4).map((value) => (
            <g key={value}>
              <path d={`M${left},${Math.round(y(value)) + 0.5}H${right}`} stroke={value === 0 ? INK.axis : INK.grid} />
              <text x={left - 8} y={y(value) + 4} fontSize={11} textAnchor="end" fill={INK.muted}>
                {tickLabel(value)}%
              </text>
            </g>
          ))}
          {bins.map((bin) => {
            const x0 = x(bin.x0) + 1;
            const w = Math.max(x(bin.x1) - x(bin.x0) - 2, 1);
            const h = bottom - y(bin.percent);
            const r = Math.min(4, h, w / 2);
            if (h <= 0) return null;
            return <path key={bin.x0} d={`M${x0},${bottom}v${-(h - r)}q0,${-r} ${r},${-r}h${w - 2 * r}q${r},0 ${r},${r}v${h - r}z`} fill={SERIES} />;
          })}
          {xTicks.map((value) => (
            <text key={value} x={x(value)} y={bottom + 17} fontSize={11} textAnchor="middle" fill={INK.muted}>
              {tickLabel(value)}
            </text>
          ))}
          <text x={(left + right) / 2} y={bottom + 37} fontSize={12} textAnchor="middle" fill={INK.secondary}>
            {result.variable.label.length < width / 9 ? result.variable.label : "Value"}
            {unitText}
          </text>
          {mean !== undefined ? (
            <>
              <path d={`M${meanX},${top - 10}V${bottom}`} stroke={INK.primary} strokeWidth={1.5} strokeDasharray="6 4" />
              <text x={Math.min(Math.max(meanX, left + half), right - half)} y={top - 16} fontSize={12} fontWeight={600} textAnchor="middle" fill={INK.primary}>
                {meanText}
              </text>
            </>
          ) : null}
        </>
      ),
      hits: bins.map((bin, i) => ({
        x: x(bin.x0) + 1,
        y: Math.min(y(bin.percent), bottom - 24),
        width: Math.max(x(bin.x1) - x(bin.x0) - 2, 1),
        height: Math.max(bottom - y(bin.percent), 24),
        title: binName(bins, i, single),
        rows: [
          { label: "Percent", value: pct(bin.percent), color: SERIES },
          { label: "Respondents", value: count(bin.n) },
        ],
      })),
    };
  };

  return (
    <ChartFrame
      name={`Histogram of ${result.variable.label}`}
      description={`Distribution from ${tickLabel(bins[0].x0)} to ${tickLabel(bins[bins.length - 1].x1)}. ${mean === undefined ? "" : `The mean is ${num(mean)}. `}${bins.map((bin, i) => `${binName(bins, i, single)}: ${pct(bin.percent)}`).join("; ")}.`}
      layout={layout}
    />
  );
}

/** Bins drawn around a single whole number (1.5 to 2.5) are named after that number. */
function binName(bins: { x0: number; x1: number }[], i: number, single: boolean): string {
  const { x0, x1 } = bins[i];
  if (single) return tickLabel((x0 + x1) / 2);
  return `${tickLabel(x0)} to ${i === bins.length - 1 ? "" : "under "}${tickLabel(x1)}`;
}
