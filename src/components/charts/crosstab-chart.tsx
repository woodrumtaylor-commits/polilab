"use client";

import type { Category, CrosstabResult, CrosstabTable } from "@/lib/stats/types";
import { count, pct } from "@/components/workspace/format";
import { ChartFrame, type ChartLayout, type Hit } from "./chart-frame";
import { HBar, Label, Legend, legendLayout } from "./marks";
import { categoryColors, inkOn, INK, MAX_SERIES, OTHER } from "./palette";
import { linear, niceDomain, ticks } from "./scale";
import { textWidth, wrapText } from "./text";
import { useLimit } from "./use-limit";

export type CrosstabChartMode = "stacked" | "grouped";

interface Series {
  codes: number[];
  label: string;
  color: string;
}

/** Column percentages: one bar (or cluster of bars) per group being compared. */
export function CrosstabChart({ result, mode }: { result: CrosstabResult; mode: CrosstabChartMode }) {
  const { table, layers, row, col, control } = result;
  const { shown, control: limitControl } = useLimit(table.colCats.length, mode === "stacked" ? 20 : 12, "groups");
  const visible = new Set(table.colCats.slice(0, shown).map((category) => category.code));
  const series = buildSeries(table, row.level);
  const panels = layers?.length
    ? layers.map((layer) => ({ title: `${control?.label}: ${layer.category.label}`, table: layer.table }))
    : [{ title: "", table }];

  const layout = (width: number): ChartLayout => {
    const legend = legendLayout(series.map((s) => ({ label: s.label, color: s.color })), width);
    const columns = panels.length > 1 && width >= 760 ? 2 : 1;
    const panelWidth = (width - (columns - 1) * 40) / columns;
    const hits: Hit[] = [];
    const max = mode === "stacked" ? 100 : groupedMax(panels.map((panel) => panel.table), series, visible);

    const drawn = panels.map((panel) => drawPanel(panel.table, panel.title, panelWidth, max));
    const body = [<Legend key="legend" layout={legend} y={0} />];
    let y = legend.height + 10;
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

  function drawPanel(panel: CrosstabTable, title: string, width: number, max: number) {
    const cats = panel.colCats.map((category, index) => ({ category, index })).filter(({ category }) => visible.has(category.code));
    const above = width < 460;
    const widest = Math.max(...cats.map(({ category }) => textWidth(category.label)));
    const gutter = above ? 0 : Math.min(widest, width * 0.3) + 12;
    const right = mode === "stacked" ? 0 : 40;
    const x = linear([0, max], [gutter, width - right]);
    const hits: Hit[] = [];
    const titleLines = title ? wrapText(title, width, 2, 13, 600) : [];
    let y = titleLines.length ? titleLines.length * 17 + 8 : 0;
    const top = y;
    const marks = cats.map(({ category, index }) => {
      const shares = series.map((s) => share(panel, s, index));
      const labelLines = wrapText(category.label, above ? width : gutter - 10, above ? 1 : 2);
      if (above) y += 20;
      const start = y;
      const barsHeight = mode === "stacked" ? 28 : series.length * 18 - 2;
      let from = 0;
      const bars = series.map((s, k) => {
        const { percent, n } = shares[k];
        const y0 = mode === "stacked" ? start : start + k * 18;
        const x0 = mode === "stacked" ? x(from) : x(0);
        const x1 = mode === "stacked" ? x(from + percent) : x(percent);
        from += percent;
        const w = mode === "stacked" ? Math.max(x1 - x0 - 2, 0) : x1 - x0;
        if (percent > 0) {
          hits.push({
            x: x0,
            y: y0,
            width: Math.max(w, mode === "stacked" ? 2 : 24),
            height: mode === "stacked" ? 28 : 16,
            radius: 4,
            title: `${col.label}: ${category.label}`,
            rows: [
              { label: s.label, value: pct(percent), color: s.color },
              { label: "Respondents", value: `${count(n)} of ${count(panel.colTotals[index].n)}` },
            ],
          });
        }
        if (mode === "grouped") {
          return (
            <g key={s.label}>
              <HBar x={x0} y={y0} width={w} height={16} fill={s.color} />
              <text x={x1 + 6} y={y0 + 12} fontSize={11} fontWeight={500} fill={INK.primary}>
                {Math.round(percent)}%
              </text>
            </g>
          );
        }
        const text = `${Math.round(percent)}%`;
        const fits = textWidth(text, 12, 600) + 10 <= w;
        return w > 0 ? (
          <g key={s.label}>
            <rect x={x0} y={y0} width={w} height={28} rx={Math.min(4, w / 2)} fill={s.color} />
            {fits ? (
              <text x={x0 + w / 2} y={y0 + 18.5} fontSize={12} fontWeight={600} textAnchor="middle" fill={inkOn(s.color)}>
                {text}
              </text>
            ) : null}
          </g>
        ) : null;
      });
      y = start + barsHeight + (mode === "stacked" ? 12 : 18);
      return (
        <g key={category.code}>
          {above ? (
            <Label x={0} y={start - 19} lines={labelLines} full={category.label} weight={500} fill={INK.primary} />
          ) : (
            <Label x={gutter - 10} y={start + barsHeight / 2} lines={labelLines} full={category.label} anchor="end" middle fill={INK.primary} />
          )}
          {bars}
        </g>
      );
    });
    const bottom = y - (mode === "stacked" ? 6 : 10);
    const values = mode === "stacked" ? [0, 25, 50, 75, 100] : ticks(0, max, 4);
    const body = (
      <>
        {titleLines.length ? <Label x={0} y={0} lines={titleLines} full={title} size={13} weight={600} fill={INK.primary} /> : null}
        {mode === "grouped"
          ? values.map((value) => <path key={value} d={`M${Math.round(x(value)) + 0.5},${top}V${bottom}`} stroke={INK.grid} />)
          : null}
        {marks}
        <path d={`M${gutter},${bottom + 0.5}H${width - right}`} stroke={INK.axis} />
        {values.map((value, i) => (
          <text
            key={value}
            x={x(value)}
            y={bottom + 16}
            fontSize={11}
            fill={INK.muted}
            textAnchor={i === 0 && gutter === 0 ? "start" : i === values.length - 1 && right === 0 ? "end" : "middle"}
          >
            {value}%
          </text>
        ))}
      </>
    );
    return { body, hits, height: bottom + 20 };
  }

  const summary = panels
    .map((panel) =>
      [
        panel.title,
        ...panel.table.colCats.map(
          (category, index) =>
            `${category.label}: ${series.map((s) => `${s.label} ${pct(share(panel.table, s, index).percent)}`).join(", ")}`,
        ),
      ]
        .filter(Boolean)
        .join(". "),
    )
    .join(". ");

  return (
    <>
      <ChartFrame
        key={mode}
        name={`${mode === "stacked" ? "Stacked" : "Grouped"} bar chart of ${row.label} by ${col.label}`}
        description={`Percent of each ${col.label} group. ${summary}.`}
        layout={layout}
      />
      {limitControl}
    </>
  );
}

/** One series per outcome category; the smallest ones fold together when there are too many to tell apart. */
function buildSeries(table: CrosstabTable, level: CrosstabResult["row"]["level"]): Series[] {
  const cats = table.rowCats;
  const single = (category: Category, color: string): Series => ({ codes: [category.code], label: category.label, color });
  const distinct = level === "nominal" ? MAX_SERIES : 7;
  if (cats.length <= distinct) {
    const colors = categoryColors(cats, level);
    return cats.map((category, i) => single(category, colors[i]));
  }
  if (level !== "nominal" && !cats.some((category) => category.tone)) {
    const colors = categoryColors(cats, level);
    if (new Set(colors).size === cats.length) return cats.map((category, i) => single(category, colors[i]));
  }
  const kept = cats
    .map((category, i) => ({ category, size: table.rowTotals[i].weightedN }))
    .sort((a, b) => b.size - a.size)
    .slice(0, MAX_SERIES)
    .map((entry) => entry.category);
  const ordered = cats.filter((category) => kept.includes(category));
  const colors = categoryColors(ordered, "nominal");
  const rest = cats.filter((category) => !kept.includes(category));
  return [
    ...ordered.map((category, i) => single(category, colors[i])),
    { codes: rest.map((category) => category.code), label: `All other (${rest.length} categories)`, color: OTHER },
  ];
}

function share(table: CrosstabTable, series: Series, colIndex: number): { percent: number; n: number } {
  let percent = 0;
  let n = 0;
  table.rowCats.forEach((category, i) => {
    if (series.codes.includes(category.code)) {
      percent += table.colPercent[i][colIndex] || 0;
      n += table.counts[i][colIndex];
    }
  });
  return { percent, n };
}

function groupedMax(tables: CrosstabTable[], series: Series[], visible: Set<number>): number {
  let max = 10;
  for (const table of tables) {
    table.colCats.forEach((category, i) => {
      if (visible.has(category.code)) for (const s of series) max = Math.max(max, share(table, s, i).percent);
    });
  }
  return Math.min(100, niceDomain(0, max, 4)[1]);
}
