import type { CrosstabResult, CrosstabTable } from "@/lib/stats/types";
import type { RowUnit } from "@/lib/data/unit";
import { countNote } from "./describe-table";
import { count, num, pct } from "../format";
import { chiSquareText } from "../statistics";
import { Cell, Head, RowHead, StatTable } from "./primitives";

export type PercentMode = "column" | "row" | "total";

const MODE_TEXT: Record<PercentMode, string> = {
  column: "percentages down each column",
  row: "percentages across each row",
  total: "percentages of the whole table",
};

export function CrosstabTables({ result, percent = "column", showCounts = false, unit }: { result: CrosstabResult; percent?: PercentMode; showCounts?: boolean; unit?: RowUnit }) {
  const { layers, control, row, col, table } = result;
  const title = `${row.label} by ${col.label}`;
  const props = { result, percent, showCounts, unit };
  if (!layers?.length) return <OneTable {...props} table={table} caption={`${title} (${MODE_TEXT[percent]})`} last />;
  return (
    <div className="space-y-8">
      {layers.map((layer) => (
        <OneTable key={layer.category.code} {...props} table={layer.table} caption={`${control?.label}: ${layer.category.label}. ${title}`} />
      ))}
      <OneTable {...props} table={table} caption={`Everyone together, without the control. ${title}`} last />
    </div>
  );
}

function OneTable({ result, table, caption, percent, showCounts, unit, last }: { result: CrosstabResult; table: CrosstabTable; caption: string; percent: PercentMode; showCounts: boolean; unit?: RowUnit; last?: boolean }) {
  const survey = !unit || unit.survey;
  const { rowCats, colCats, rowTotals, colTotals } = table;
  const grid = { column: table.colPercent, row: table.rowPercent, total: table.totalPercent }[percent];
  const byRow = percent === "row";
  const n = (value: number) => (showCounts ? <span className="block text-xs text-slate-500"> ({count(value)})</span> : null);
  return (
    <StatTable
      caption={caption}
      notes={
        <>
          <p>
            {table.test
              ? `${chiSquareText(table.test)}${table.cramersV !== null ? `; Cramér’s V = ${num(table.cramersV)}` : ""}.`
              : "No significance test: it needs at least two rows and two columns with cases."}
          </p>
          {last ? (
            <p>
              {countNote(unit)}
              {!byRow && colTotals.some((total) => total.n < 30) ? ` A bold N marks a group with fewer than 30 ${survey ? "people" : unit?.many}: read its percentages with caution.` : ""}
              {showCounts ? ` Counts in parentheses are ${survey ? "people interviewed" : unit?.many}, too.` : ""}
              {result.sample.weighted ? " Percentages are weighted, so they can differ from a hand calculation with N." : ""}
            </p>
          ) : null}
        </>
      }
    >
      <thead>
        <tr>
          <Head first rows={2}>
            {result.row.label}
          </Head>
          <Head group span={colCats.length}>
            {result.col.label}
          </Head>
          <Head rows={2}>Total</Head>
          {byRow ? <Head rows={2}>N</Head> : null}
        </tr>
        <tr>
          {colCats.map((category) => (
            <Head key={category.code} className="min-w-24">
              {category.label}
            </Head>
          ))}
        </tr>
      </thead>
      <tbody>
        {rowCats.map((category, i) => (
          <tr key={category.code} className="border-b border-slate-100 last:border-0">
            <RowHead>{category.label}</RowHead>
            {colCats.map((col, j) => (
              <Cell key={col.code}>
                {pct(grid[i][j])}
                {n(table.counts[i][j])}
              </Cell>
            ))}
            <Cell className="!text-slate-600">
              {byRow ? "100.0%" : pct(rowTotals[i].percent)}
              {n(rowTotals[i].n)}
            </Cell>
            {byRow ? <Cell className="!text-slate-600">{count(rowTotals[i].n)}</Cell> : null}
          </tr>
        ))}
      </tbody>
      <tfoot className="border-t border-slate-800">
        <tr>
          <RowHead className="!font-semibold">Total</RowHead>
          {colTotals.map((total, j) => (
            <Cell key={colCats[j].code} className="font-semibold">
              {percent === "column" ? "100.0%" : pct(total.percent)}
            </Cell>
          ))}
          <Cell className="font-semibold">100.0%</Cell>
          {byRow ? <Cell className="font-semibold">{count(table.n)}</Cell> : null}
        </tr>
        {byRow ? null : (
          <tr>
            <RowHead className="!text-slate-600">N</RowHead>
            {colTotals.map((total, j) => (
              <Cell key={colCats[j].code} className={total.n < 30 ? "font-semibold !text-amber-800" : "!text-slate-600"}>
                {count(total.n)}
              </Cell>
            ))}
            <Cell className="!text-slate-600">{count(table.n)}</Cell>
          </tr>
        )}
      </tfoot>
    </StatTable>
  );
}
