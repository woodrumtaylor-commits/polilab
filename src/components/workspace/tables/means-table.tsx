import type { MeansResult, MeansTable } from "@/lib/stats/types";
import type { RowUnit } from "@/lib/data/unit";
import { countNote } from "./describe-table";
import { count, num } from "../format";
import { meansTestText } from "../statistics";
import { Cell, Head, RowHead, StatTable } from "./primitives";

export function MeansTables({ result, unit }: { result: MeansResult; unit?: RowUnit }) {
  const { layers, control, outcome, group, table } = result;
  const title = `Average ${outcome.label} by ${group.label}`;
  if (!layers?.length) return <OneTable result={result} table={table} caption={title} unit={unit} last />;
  return (
    <div className="space-y-8">
      {layers.map((layer) => (
        <OneTable key={layer.category.code} result={result} table={layer.table} caption={`${control?.label}: ${layer.category.label}. ${title}`} unit={unit} />
      ))}
      <OneTable result={result} table={table} caption={`Everyone together, without the control. ${title}`} unit={unit} last />
    </div>
  );
}

function OneTable({ result, table, caption, unit, last }: { result: MeansResult; table: MeansTable; caption: string; unit?: RowUnit; last?: boolean }) {
  const { difference, test } = table;
  const label = (code: number) => table.groups.find((g) => g.category.code === code)?.category.label ?? String(code);
  return (
    <StatTable
      caption={caption}
      notes={
        <>
          {difference ? (
            <p>
              Difference ({label(difference.between[1])} minus {label(difference.between[0])}): {num(difference.estimate)}, 95% CI {num(difference.ciLow)} to{" "}
              {num(difference.ciHigh)}.
            </p>
          ) : null}
          <p>{test ? `${meansTestText(test)}.` : "No significance test: it needs at least two groups with cases."}</p>
          {last ? <p>{countNote(unit)}{result.sample.weighted ? " All other figures are weighted." : ""}</p> : null}
        </>
      }
    >
      <thead>
        <tr>
          <Head first>{result.group.label}</Head>
          <Head>Mean</Head>
          <Head>Std. deviation</Head>
          <Head>Std. error</Head>
          <Head>95% confidence interval</Head>
          <Head>N</Head>
        </tr>
      </thead>
      <tbody>
        {table.groups.map((g) => (
          <tr key={g.category.code} className="border-b border-slate-100 last:border-0">
            <RowHead>{g.category.label}</RowHead>
            <Cell className="font-medium">{num(g.mean)}</Cell>
            <Cell>{num(g.sd)}</Cell>
            <Cell>{num(g.se)}</Cell>
            <Cell>
              {num(g.ciLow)} to {num(g.ciHigh)}
            </Cell>
            <Cell className="!text-slate-600">{count(g.n)}</Cell>
          </tr>
        ))}
      </tbody>
      <tfoot className="border-t border-slate-800">
        <tr>
          <RowHead className="!font-semibold">Total (everyone)</RowHead>
          <Cell className="font-semibold">{num(table.overall.mean)}</Cell>
          <Cell className="font-semibold">{num(table.overall.sd)}</Cell>
          <Cell className="font-semibold">{num(table.overall.se)}</Cell>
          <Cell className="font-semibold">
            {num(table.overall.ciLow)} to {num(table.overall.ciHigh)}
          </Cell>
          <Cell className="font-semibold">{count(table.overall.n)}</Cell>
        </tr>
      </tfoot>
    </StatTable>
  );
}
