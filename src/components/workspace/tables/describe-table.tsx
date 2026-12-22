import type { DescribeResult } from "@/lib/stats/types";
import { count, num, pct } from "../format";
import { Cell, Head, RowHead, StatTable } from "./primitives";

export function DescribeTables({ result }: { result: DescribeResult }) {
  const { summary, frequencies, variable, sample } = result;
  const weightedNote = sample.weighted ? " Percentages are weighted." : "";
  return (
    <div className="space-y-8">
      {summary ? (
        <StatTable narrow caption={`Summary of ${variable.label}`} notes={<p>N is the number of people interviewed.{sample.weighted ? " All other figures are weighted." : ""}</p>}>
          <thead>
            <tr>
              <Head first>Statistic</Head>
              <Head>Value</Head>
            </tr>
          </thead>
          <tbody>
            {(
              [
                ["Mean (average)", num(summary.mean)],
                ["95% confidence interval of the mean", `${num(summary.ciLow)} to ${num(summary.ciHigh)}`],
                ["Standard deviation", num(summary.sd)],
                ["Median (middle value)", num(summary.median)],
                ["Middle half of cases (25th to 75th percentile)", `${num(summary.q1)} to ${num(summary.q3)}`],
                ["Lowest and highest value", `${num(summary.min)} to ${num(summary.max)}`],
                ["N", count(summary.n)],
              ] as const
            ).map(([label, value]) => (
              <tr key={label} className="border-b border-slate-100 last:border-0">
                <RowHead>{label}</RowHead>
                <Cell>{value}</Cell>
              </tr>
            ))}
          </tbody>
        </StatTable>
      ) : null}
      {frequencies ? (
        <StatTable narrow caption={`${variable.label}: how many gave each answer`} notes={<p>N is the number of people interviewed.{weightedNote}</p>}>
          <thead>
            <tr>
              <Head first>{summary ? "Value" : "Category"}</Head>
              <Head>Percent</Head>
              {frequencies[0]?.cumulativePercent !== undefined ? <Head>Cumulative</Head> : null}
              <Head>N</Head>
            </tr>
          </thead>
          <tbody>
            {frequencies.map((row) => (
              <tr key={row.code} className="border-b border-slate-100 last:border-0">
                <RowHead>{row.label}</RowHead>
                <Cell>{pct(row.percent)}</Cell>
                {row.cumulativePercent !== undefined ? <Cell className="!text-slate-600">{pct(row.cumulativePercent)}</Cell> : null}
                <Cell className="!text-slate-600">{count(row.n)}</Cell>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t border-slate-800">
            <tr>
              <RowHead className="!font-semibold">Total</RowHead>
              <Cell className="font-semibold">100.0%</Cell>
              {frequencies[0]?.cumulativePercent !== undefined ? <Cell /> : null}
              <Cell className="font-semibold">{count(sample.nValid)}</Cell>
            </tr>
          </tfoot>
        </StatTable>
      ) : null}
    </div>
  );
}
