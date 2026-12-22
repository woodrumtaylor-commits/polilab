import type { CorrelationResult } from "@/lib/stats/types";
import { coef, count, fixed, pValue, stars } from "../format";
import { Cell, Head, RowHead, SignificanceLegend, StatTable } from "./primitives";

export function CorrelationTable({ result }: { result: CorrelationResult }) {
  const { r, r2, line, test, x, y, sample } = result;
  const rows: [string, string][] = [
    ["Correlation (Pearson’s r)", `${fixed(r, 3)}${stars(test.p)}`],
    ["p-value", pValue(test.p)],
    ["Shared variance (r²)", fixed(r2, 3)],
    ["Slope of the line", `${coef(line.slope)} (SE ${coef(line.slopeSe)})`],
    ["Intercept of the line", coef(line.intercept)],
    ["N", count(sample.nValid)],
  ];
  return (
    <StatTable
      narrow
      caption={`${y.label} and ${x.label}`}
      notes={
        <>
          <p>
            The slope is the change in {y.label} when {x.label} goes up by one.
          </p>
          <SignificanceLegend />
        </>
      }
    >
      <thead>
        <tr>
          <Head first>Statistic</Head>
          <Head>Value</Head>
        </tr>
      </thead>
      <tbody>
        {rows.map(([label, value]) => (
          <tr key={label} className="border-b border-slate-100 last:border-0">
            <RowHead>{label}</RowHead>
            <Cell>{value}</Cell>
          </tr>
        ))}
      </tbody>
    </StatTable>
  );
}
