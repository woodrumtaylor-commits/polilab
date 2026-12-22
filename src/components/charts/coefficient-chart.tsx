"use client";

import type { Coefficient, RegressionResult } from "@/lib/stats/types";
import { coef, pStatement, ratio, stars } from "@/components/workspace/format";
import { ChartFrame, type ChartLayout, type Hit } from "./chart-frame";
import { Label, Legend, legendLayout, XAxis } from "./marks";
import { INK, SERIES } from "./palette";
import { linear, logTicks, niceDomain, tickLabel, ticks } from "./scale";
import { textWidth, wrapText } from "./text";

type Row = { type: "heading"; text: string } | { type: "term"; text: string; indent: boolean; term: Coefficient };

/** Coefficient plot with 95% intervals; odds ratios on a log scale for a logistic regression. */
export function CoefficientChart({ result, labelOf }: { result: RegressionResult; labelOf: (variable: string) => string }) {
  const odds = result.model === "logit";
  const terms = result.coefficients.filter((term) => term.variable !== null);
  const rows: Row[] = [];
  let heading = "";
  for (const term of terms) {
    if (term.category) {
      const text = `${labelOf(term.variable!)} (compared with ${term.reference?.label ?? "the reference"})`;
      if (text !== heading) rows.push({ type: "heading", text });
      heading = text;
      rows.push({ type: "term", text: term.category.label, indent: true, term });
    } else {
      heading = "";
      rows.push({ type: "term", text: labelOf(term.variable!), indent: false, term });
    }
  }
  const value = (term: Coefficient) => (odds ? (term.oddsRatio ?? Math.exp(term.estimate)) : term.estimate);
  const low = (term: Coefficient) => (odds ? (term.oddsRatioLow ?? Math.exp(term.ciLow)) : term.ciLow);
  const high = (term: Coefficient) => (odds ? (term.oddsRatioHigh ?? Math.exp(term.ciHigh)) : term.ciHigh);
  const show = (v: number) => (odds ? ratio(v) : coef(v));

  const layout = (width: number): ChartLayout => {
    const none = odds ? 1 : 0;
    const ends = terms.flatMap((term) => [low(term), high(term), value(term)]).filter(Number.isFinite);
    const position = (v: number) => (odds ? Math.log10(Math.min(Math.max(v, 0.001), 1000)) : v);
    const min = Math.min(position(none), ...ends.map(position));
    const max = Math.max(position(none), ...ends.map(position));
    const pad = (max - min) * 0.06 || 0.3;
    const domain: [number, number] = odds ? [min - pad, max + pad] : niceDomain(min, max, 5);
    const tickValues = odds ? logTicks(10 ** domain[0], 10 ** domain[1], width < 480 ? 5 : 8) : ticks(domain[0], domain[1], width < 480 ? 3 : 6);

    const legend = legendLayout(
      [
        { label: "Statistically significant (p < .05)", color: SERIES, shape: "dot" },
        { label: "Not significant", color: SERIES, shape: "hollow" },
      ],
      width,
    );
    const widest = Math.max(...rows.map((row) => (row.type === "term" ? textWidth(row.text) + (row.indent ? 14 : 0) : 0)));
    const gutter = Math.min(widest, width * 0.36) + 14;
    const right = width - 82;
    const scale = linear(domain, [gutter + 8, right]);
    const x = (v: number) => Math.min(Math.max(scale(position(v)), gutter), right + 4);

    const top = legend.height + 26;
    let y = top;
    const placed = rows.map((row, i) => {
      if (row.type === "heading") {
        const lines = wrapText(row.text, width - 8, 2, 12, 600);
        const at = y + (i === 0 ? 0 : 8);
        y = at + lines.length * 15 + 4;
        return { row, y: at, lines };
      }
      const lines = wrapText(row.text, gutter - 14 - (row.indent ? 14 : 0), 2);
      const height = lines.length > 1 ? 40 : 32;
      const at = y + height / 2;
      y += height;
      return { row, y: at, lines };
    });
    const bottom = y + 4;
    const zero = x(none);
    const hits: Hit[] = [];
    const axisTitle = odds ? "Odds ratio (log scale)" : "Change in the outcome";
    const zeroText = odds ? "No difference (1)" : "No effect (0)";
    const half = textWidth(zeroText, 11, 500) / 2;

    return {
      height: bottom + 44,
      hits,
      body: (
        <>
          <Legend layout={legend} y={0} />
          <XAxis scale={x} values={tickValues} labels={tickValues.map(tickLabel)} top={top} bottom={bottom} title={axisTitle} titleX={(gutter + right) / 2} />
          <path d={`M${zero},${top - 4}V${bottom}`} stroke={INK.secondary} strokeWidth={1.5} strokeDasharray="6 4" />
          <text x={Math.min(Math.max(zero, half), width - half)} y={top - 10} fontSize={11} fontWeight={500} textAnchor="middle" fill={INK.secondary}>
            {zeroText}
          </text>
          {placed.map(({ row, y: at, lines }) => {
            if (row.type === "heading") {
              return (
                <g key={`h-${row.text}`}>
                  <rect x={0} y={at - 1} width={Math.max(...lines.map((line) => textWidth(line, 12, 600))) + 6} height={lines.length * 15 + 3} fill={INK.surface} />
                  <Label x={0} y={at} lines={lines} full={row.text} weight={600} fill={INK.primary} />
                </g>
              );
            }
            const { term } = row;
            const significant = term.p < 0.05;
            const estimate = value(term);
            hits.push({
              x: Math.min(x(low(term)), x(estimate) - 12),
              y: at - 13,
              width: Math.max(x(high(term)), x(estimate) + 12) - Math.min(x(low(term)), x(estimate) - 12),
              height: 26,
              title: term.label,
              rows: [
                { label: odds ? "Odds ratio" : "Coefficient", value: show(estimate), color: SERIES },
                { label: "95% interval", value: `${show(low(term))} to ${show(high(term))}` },
                { label: "p-value", value: pStatement(term.p) },
              ],
            });
            return (
              <g key={term.term}>
                <Label x={row.indent ? 14 : 0} y={at} lines={lines} full={row.text} middle weight={row.indent ? 400 : 600} fill={INK.primary} />
                <path d={`M${x(low(term))},${at}H${x(high(term))}`} stroke={SERIES} strokeWidth={2} />
                <circle cx={x(estimate)} cy={at} r={6} fill={INK.surface} />
                <circle cx={x(estimate)} cy={at} r={significant ? 4.5 : 3.5} fill={significant ? SERIES : INK.surface} stroke={SERIES} strokeWidth={significant ? 0 : 2} />
                <text x={width - 24} y={at + 4} fontSize={12} fontWeight={600} textAnchor="end" fill={INK.primary}>
                  {show(estimate)}
                </text>
                <text x={width - 23} y={at + 4} fontSize={12} fill={INK.secondary}>
                  {stars(term.p)}
                </text>
              </g>
            );
          })}
        </>
      ),
    };
  };

  return (
    <ChartFrame
      name={`Coefficient plot for ${result.outcome.label}`}
      description={`${odds ? "Odds ratios" : "Coefficients"} with 95% confidence intervals. ${terms
        .map((term) => `${term.label}: ${show(value(term))} (${show(low(term))} to ${show(high(term))}), ${pStatement(term.p)}`)
        .join("; ")}.`}
      layout={layout}
    />
  );
}
