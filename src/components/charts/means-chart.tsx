"use client";

import type { MeansResult, MeansTable } from "@/lib/stats/types";
import { count, num } from "@/components/workspace/format";
import { ChartFrame, type ChartLayout, type Hit } from "./chart-frame";
import { Label, XAxis } from "./marks";
import { categoryColors, INK, SERIES } from "./palette";
import { linear, niceDomain, tickLabel, ticks } from "./scale";
import { textWidth, wrapText } from "./text";
import { useLimit } from "./use-limit";

/** Dot plot of group means with 95% confidence-interval whiskers. */
export function MeansChart({ result }: { result: MeansResult }) {
  const { table, layers, outcome, group, control } = result;
  const { shown, control: limitControl } = useLimit(table.groups.length, 24, "groups");
  const visible = new Set(table.groups.slice(0, shown).map((g) => g.category.code));
  const categories = table.groups.map((g) => g.category);
  const toned = categories.some((category) => category.tone);
  const palette = categoryColors(categories, "nominal");
  const colorOf = (code: number) => (toned ? (palette[categories.findIndex((c) => c.code === code)] ?? SERIES) : SERIES);
  const panels = layers?.length
    ? layers.map((layer) => ({ title: `${control?.label}: ${layer.category.label}`, table: layer.table }))
    : [{ title: "", table }];

  const ends = panels
    .flatMap((panel) => panel.table.groups.filter((g) => visible.has(g.category.code)).flatMap((g) => [g.ciLow, g.ciHigh, g.mean]))
    .concat(panels.map((panel) => panel.table.overall.mean))
    .filter(Number.isFinite);
  const spread = Math.max(...ends) - Math.min(...ends);
  const domain = niceDomain(Math.min(...ends) - spread * 0.02, Math.max(...ends) + spread * 0.02, 5);

  const layout = (width: number): ChartLayout => {
    const columns = panels.length > 1 && width >= 760 ? 2 : 1;
    const panelWidth = (width - (columns - 1) * 40) / columns;
    const hits: Hit[] = [];
    const body: React.ReactNode[] = [];
    const drawn = panels.map((panel) => drawPanel(panel.table, panel.title, panelWidth));
    let y = 0;
    for (let i = 0; i < drawn.length; i += columns) {
      const line = drawn.slice(i, i + columns);
      line.forEach((panel, j) => {
        const dx = j * (panelWidth + 40);
        const dy = y;
        body.push(
          <g key={i + j} transform={`translate(${dx} ${dy})`}>
            {panel.body}
          </g>,
        );
        hits.push(...panel.hits.map((hit) => ({ ...hit, x: hit.x + dx, y: hit.y + dy })));
      });
      y += Math.max(...line.map((panel) => panel.height)) + 24;
    }
    return { height: y - 20, body, hits };
  };

  function drawPanel(panel: MeansTable, title: string, width: number) {
    const groups = panel.groups.filter((g) => visible.has(g.category.code));
    const widest = Math.max(...groups.map((g) => textWidth(g.category.label)));
    const gutter = Math.min(widest, width * 0.34) + 14;
    const right = width - 52;
    const x = linear(domain, [gutter + 6, right]);
    const titleLines = title ? wrapText(title, width, 2, 13, 600) : [];
    const offset = titleLines.length ? titleLines.length * 17 + 8 : 0;
    const top = offset + 22;
    const rowHeight = 38;
    const bottom = top + groups.length * rowHeight;
    const values = ticks(domain[0], domain[1], width < 480 ? 3 : 5);
    const overallText = `Overall ${num(panel.overall.mean)}`;
    const half = textWidth(overallText, 11, 500) / 2;
    const overallX = x(panel.overall.mean);
    const axisTitle = `Average: ${outcome.label}`;
    const titleSpace = width - 8;
    const body = (
      <>
        {titleLines.length ? <Label x={0} y={0} lines={titleLines} full={title} size={13} weight={600} fill={INK.primary} /> : null}
        <XAxis
          scale={x}
          values={values}
          labels={values.map(tickLabel)}
          top={top}
          bottom={bottom}
          title={wrapText(axisTitle, titleSpace, 1)[0]}
          titleX={Math.max(Math.min((gutter + right) / 2, width - textWidth(axisTitle) / 2), Math.min(textWidth(axisTitle) / 2, width / 2))}
        />
        <path d={`M${overallX},${top - 4}V${bottom}`} stroke={INK.secondary} strokeWidth={1.5} strokeDasharray="6 4" />
        <text x={Math.min(Math.max(overallX, half), width - half)} y={top - 9} fontSize={11} fontWeight={500} textAnchor="middle" fill={INK.secondary}>
          {overallText}
        </text>
        {groups.map((g, i) => {
          const mid = top + i * rowHeight + rowHeight / 2;
          const color = colorOf(g.category.code);
          const hasInterval = Number.isFinite(g.ciLow) && Number.isFinite(g.ciHigh);
          const end = hasInterval ? x(g.ciHigh) : x(g.mean);
          return (
            <g key={g.category.code}>
              <Label x={gutter - 10} y={mid} lines={wrapText(g.category.label, gutter - 12, 2)} full={g.category.label} anchor="end" middle fill={INK.primary} />
              {hasInterval ? (
                <path d={`M${x(g.ciLow)},${mid}H${x(g.ciHigh)}M${x(g.ciLow)},${mid - 5}v10M${x(g.ciHigh)},${mid - 5}v10`} stroke={color} strokeWidth={2} fill="none" />
              ) : null}
              <circle cx={x(g.mean)} cy={mid} r={6} fill={INK.surface} />
              <circle cx={x(g.mean)} cy={mid} r={4.5} fill={color} />
              <text x={end + 10} y={mid + 4} fontSize={12} fontWeight={600} fill={INK.primary} stroke={INK.surface} strokeWidth={3} paintOrder="stroke">
                {num(g.mean)}
              </text>
            </g>
          );
        })}
      </>
    );
    const hits: Hit[] = groups.map((g, i) => {
      const from = Number.isFinite(g.ciLow) ? x(g.ciLow) : x(g.mean);
      const to = Number.isFinite(g.ciHigh) ? x(g.ciHigh) : x(g.mean);
      return {
        x: Math.min(from, x(g.mean) - 12),
        y: top + i * rowHeight + rowHeight / 2 - 13,
        width: Math.max(to, x(g.mean) + 12) - Math.min(from, x(g.mean) - 12),
        height: 26,
        title: g.category.label,
        rows: [
          { label: "Average", value: num(g.mean), color: colorOf(g.category.code) },
          { label: "95% interval", value: `${num(g.ciLow)} to ${num(g.ciHigh)}` },
          { label: "Respondents", value: count(g.n) },
        ],
      };
    });
    return { body, hits, height: bottom + 42 };
  }

  return (
    <>
      <ChartFrame
        name={`Dot plot of average ${outcome.label} by ${group.label}`}
        description={`Average with 95% confidence interval for each group. ${panels
          .map((panel) =>
            [panel.title, ...panel.table.groups.map((g) => `${g.category.label}: ${num(g.mean)} (${num(g.ciLow)} to ${num(g.ciHigh)})`)]
              .filter(Boolean)
              .join("; "),
          )
          .join(". ")}.`}
        layout={layout}
      />
      {limitControl}
    </>
  );
}
