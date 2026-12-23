"use client";

import type { DescribeResult, FrequencyRow } from "@/lib/stats/types";
import { count, pct } from "@/components/workspace/format";
import { ChartFrame, type ChartLayout } from "./chart-frame";
import { HBar, Label, XAxis } from "./marks";
import { categoryColors, INK, SERIES } from "./palette";
import { linear, ticks } from "./scale";
import { textWidth, wrapText } from "./text";
import { useLimit } from "./use-limit";

/** Horizontal bars: the share of respondents (or states, or cases) in each category. */
export function FrequencyChart({ result, unitMany = "respondents" }: { result: DescribeResult; unitMany?: string }) {
  const all = result.frequencies ?? [];
  const { shown, limited, control } = useLimit(all.length, 20, "categories");
  const biggest = [...all].sort((a, b) => b.percent - a.percent).slice(0, shown);
  const rows = limited ? (result.variable.level === "nominal" ? biggest : all.slice(0, shown)) : all;
  const toned = all.some((row) => row.tone);
  const colors = categoryColors(all, "nominal");
  const colorOf = (row: FrequencyRow) => (toned ? colors[all.indexOf(row)] : SERIES);

  const layout = (width: number): ChartLayout => {
    const widest = Math.max(...rows.map((row) => textWidth(row.label)));
    const gutter = Math.min(widest, width * (width < 480 ? 0.36 : 0.32)) + 12;
    const labels = rows.map((row) => wrapText(row.label, gutter - 10, 2));
    const rowHeight = labels.some((lines) => lines.length > 1) ? 40 : 34;
    const max = Math.max(...rows.map((row) => row.percent), 1);
    const steps = ticks(0, max * 1.001, width < 480 ? 3 : 5);
    const step = steps[1] - steps[0];
    const top = Math.min(100, Math.ceil(max / step - 1e-9) * step);
    const axis = ticks(0, top, width < 480 ? 3 : 5);
    const x = linear([0, top], [gutter, width - 48]);
    const bottom = rows.length * rowHeight + 4;
    return {
      height: bottom + 44,
      body: (
        <>
          <XAxis scale={x} values={axis} labels={axis.map((value) => `${value}%`)} top={0} bottom={bottom} title={`Percent of ${unitMany}`} titleX={(gutter + width - 48) / 2} />
          {rows.map((row, i) => {
            const mid = i * rowHeight + rowHeight / 2 + 2;
            return (
              <g key={row.code}>
                <Label x={gutter - 10} y={mid} lines={labels[i]} full={row.label} anchor="end" middle fill={INK.primary} />
                <HBar x={gutter} y={mid - 11} width={x(row.percent) - gutter} height={22} fill={colorOf(row)} />
                <text x={x(row.percent) + 7} y={mid + 4} fontSize={12} fontWeight={600} fill={INK.primary}>
                  {pct(row.percent)}
                </text>
              </g>
            );
          })}
          <path d={`M${gutter - 0.5},0V${bottom}`} stroke={INK.axis} />
        </>
      ),
      hits: rows.map((row, i) => ({
        x: gutter,
        y: i * rowHeight + rowHeight / 2 - 9,
        width: Math.max(x(row.percent) - gutter, 24),
        height: 22,
        title: row.label,
        rows: [
          { label: "Percent", value: pct(row.percent), color: colorOf(row) },
          { label: "95% interval", value: `${pct(row.ciLow)} to ${pct(row.ciHigh)}` },
          { label: "Respondents", value: count(row.n) },
        ],
      })),
    };
  };

  return (
    <>
      <ChartFrame
        name={`Bar chart of ${result.variable.label}`}
        description={`Percent of ${unitMany} in each category. ${all.map((row) => `${row.label}: ${pct(row.percent)}`).join("; ")}.`}
        layout={layout}
      />
      {control}
    </>
  );
}
