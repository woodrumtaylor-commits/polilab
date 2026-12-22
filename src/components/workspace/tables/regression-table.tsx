import { Fragment } from "react";
import type { Coefficient, RegressionResult } from "@/lib/stats/types";
import { coef, count, fixed, num, pct, pValue, ratio, stars } from "../format";
import { Cell, Head, RowHead, SignificanceLegend, StatTable } from "./primitives";

export function RegressionTables({ result, labelOf }: { result: RegressionResult; labelOf: (variable: string) => string }) {
  const logit = result.model === "logit";
  const columns = logit ? 7 : 6;
  const intercept = result.coefficients.find((term) => term.variable === null);
  const terms = result.coefficients.filter((term) => term.variable !== null);
  const stat = result.statisticType;
  const { fit } = result;
  const fitRows: [string, string][] = logit
    ? [
        ...(fit.pseudoR2 !== undefined ? [["Pseudo R² (McFadden)", fixed(fit.pseudoR2, 3)] as [string, string]] : []),
        ...(fit.percentCorrect !== undefined ? [["Correctly predicted", pct(fit.percentCorrect)] as [string, string]] : []),
      ]
    : [
        ...(fit.r2 !== undefined ? [["R²", fixed(fit.r2, 3)] as [string, string]] : []),
        ...(fit.adjR2 !== undefined ? [["Adjusted R²", fixed(fit.adjR2, 3)] as [string, string]] : []),
      ];

  const row = (term: Coefficient, label: string, indent = false) => (
    <tr className="border-b border-slate-100 last:border-0">
      <RowHead indent={indent}>{label}</RowHead>
      {logit ? (
        <Cell className="font-medium">
          {ratio(term.oddsRatio ?? Math.exp(term.estimate))}
          {stars(term.p)}
        </Cell>
      ) : null}
      <Cell className={logit ? undefined : "font-medium"}>
        {coef(term.estimate)}
        {logit ? "" : stars(term.p)}
      </Cell>
      <Cell>{coef(term.se)}</Cell>
      <Cell>{num(term.statistic)}</Cell>
      <Cell>{pValue(term.p)}</Cell>
      <Cell>
        {logit
          ? `${ratio(term.oddsRatioLow ?? Math.exp(term.ciLow))} to ${ratio(term.oddsRatioHigh ?? Math.exp(term.ciHigh))}`
          : `${coef(term.ciLow)} to ${coef(term.ciHigh)}`}
      </Cell>
    </tr>
  );

  return (
    <div className="space-y-8">
      <StatTable
        caption={
          logit
            ? `Logistic regression predicting ${result.event ? `“${result.event.label}”` : "the outcome"} (${result.outcome.label})`
            : `Linear regression predicting ${result.outcome.label}`
        }
        notes={
          <>
            <SignificanceLegend />
            {logit ? <p>An odds ratio above 1 means the outcome becomes more likely, below 1 less likely.</p> : null}
          </>
        }
      >
        <thead>
          <tr>
            <Head first>Predictor</Head>
            {logit ? <Head>Odds ratio</Head> : null}
            <Head>{logit ? "Coefficient (log odds)" : "Coefficient"}</Head>
            <Head>Std. error</Head>
            <Head>{stat}</Head>
            <Head>p-value</Head>
            <Head>{logit ? "95% CI of odds ratio" : "95% confidence interval"}</Head>
          </tr>
        </thead>
        <tbody>
          {terms.map((term, i) => {
            if (!term.category) return <Fragment key={term.term}>{row(term, labelOf(term.variable!))}</Fragment>;
            const first = terms[i - 1]?.variable !== term.variable;
            return (
              <Fragment key={term.term}>
                {first ? (
                  <tr>
                    <RowHead span={columns} className="!pb-0.5">
                      {labelOf(term.variable!)} <span className="text-slate-500">(compared with {term.reference?.label ?? "the reference"})</span>
                    </RowHead>
                  </tr>
                ) : null}
                {row(term, term.category.label, true)}
              </Fragment>
            );
          })}
          {intercept ? row(intercept, "Intercept (constant)") : null}
        </tbody>
        <tfoot className="border-t border-slate-800">
          {[...fitRows, ["N", count(result.sample.nValid)] as [string, string]].map(([label, value]) => (
            <tr key={label}>
              <RowHead>{label}</RowHead>
              <Cell>{value}</Cell>
              <td colSpan={columns - 2} />
            </tr>
          ))}
        </tfoot>
      </StatTable>
      {result.predictedChanges?.length ? (
        <StatTable
          narrow
          caption={`Predicted chance of ${result.event ? `“${result.event.label}”` : "the outcome"}`}
          notes={<p>Each line moves one predictor and holds the others at their averages.</p>}
        >
          <thead>
            <tr>
              <Head first>When this changes</Head>
              <Head>Chance goes from</Head>
              <Head>to</Head>
            </tr>
          </thead>
          <tbody>
            {result.predictedChanges.map((change) => (
              <tr key={change.term} className="border-b border-slate-100 last:border-0">
                <RowHead>
                  {change.label}
                  <span className="block text-xs text-slate-500">
                    {change.fromLabel} → {change.toLabel}
                  </span>
                </RowHead>
                <Cell>{pct(change.probabilityFrom * 100)}</Cell>
                <Cell>{pct(change.probabilityTo * 100)}</Cell>
              </tr>
            ))}
          </tbody>
        </StatTable>
      ) : null}
    </div>
  );
}
