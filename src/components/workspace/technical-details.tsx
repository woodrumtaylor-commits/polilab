import type { ReactNode } from "react";
import type { Dataset } from "@/lib/data/dataset";
import { rowUnit } from "@/lib/data/unit";
import type { AnalysisResult } from "@/lib/stats/types";
import { weightLine } from "./builder";
import { coef, count, df, fixed, num, pct, pStatement, plural } from "./format";
import { chiSquareName, chiSquareText, meansTestName, meansTestText } from "./statistics";

type Item = [label: string, value: ReactNode];

/** The statistics behind the reading, for students who need to report them. */
export function TechnicalDetails({ result, dataset }: { result: AnalysisResult; dataset: Dataset }) {
  const { sample, warnings } = result;
  const unit = rowUnit(dataset.meta);
  const items: Item[] = [
    ...testItems(result),
    ["Cases used", `${count(sample.nValid)} of ${count(sample.nTotal)} ${unit.many}`],
    [
      "Left out",
      `${plural(sample.nMissing, unit.one)} without ${unit.survey ? "an answer" : "a value"} on every variable used` +
        (sample.nTotal > sample.nEligible
          ? `; ${count(sample.nTotal - sample.nEligible)} more ${result.spec.filters?.length ? "removed by your filters" : ""}${result.spec.filters?.length && sample.weighted ? " or " : ""}${sample.weighted ? "without a survey weight (for example, not interviewed again after the election)" : ""}`
          : ""),
    ],
    ["Weights", sample.weighted ? weightLine(dataset, result.spec, sample) : dataset.hasWeights ? "Not used: figures describe only the people interviewed." : "This dataset has no survey weights."],
  ];
  if (sample.effectiveN !== undefined) {
    items.push(["Effective sample size", `${count(sample.effectiveN)}: weighting makes estimates about as precise as an unweighted sample of this size.`]);
  }
  return (
    <div className="space-y-4">
      <dl className="grid gap-x-6 gap-y-2.5 text-sm @xl:grid-cols-[13rem_minmax(0,1fr)]">
        {items.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="font-medium text-slate-700">{label}</dt>
            <dd className="tabular mb-1 text-slate-800 @xl:mb-0">{value}</dd>
          </div>
        ))}
      </dl>
      {warnings.length > 0 ? (
        <div>
          <h4 className="text-sm font-medium text-slate-700">Worth knowing</h4>
          <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm text-slate-800">
            {warnings.map((warning, i) => (
              <li key={i}>{warning.message}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function testItems(result: AnalysisResult): Item[] {
  switch (result.kind) {
    case "describe":
      return [
        ...(result.mode ? [["Most common answer (mode)", result.mode.map((category) => category.label).join(", ")] as Item] : []),
        ...(result.median ? [["Middle answer (median)", result.median.label] as Item] : []),
        ...(result.summary ? [["Standard error of the mean", num(result.summary.se)] as Item] : []),
      ];
    case "crosstab": {
      const tables = [
        ...(result.layers ?? []).map((layer) => ({ name: `${result.control?.label}: ${layer.category.label}`, table: layer.table })),
        { name: result.layers ? "Everyone together" : "", table: result.table },
      ];
      const { test } = result.table;
      return [
        ...(test ? [["Test", `${chiSquareName(test)}: are the two variables related in the population?`] as Item] : []),
        ...tables.flatMap(({ name, table }): Item[] => [
          [name ? `Result, ${name}` : "Result", table.test ? chiSquareText(table.test) : "Could not be computed"],
        ]),
        ...(test ? [["Pearson chi-square", `χ² = ${num(test.chi2)}, ${plural(test.df, "degree")} of freedom`] as Item] : []),
        ...(result.table.cramersV !== null ? [["Strength (Cramér’s V)", `${num(result.table.cramersV)} on a scale from 0 (no relationship) to 1 (perfect)`] as Item] : []),
        ["Cells with expected count below 5", `${result.table.cellsBelow5} of ${result.table.rowCats.length * result.table.colCats.length}`],
      ];
    }
    case "means": {
      const tables = [
        ...(result.layers ?? []).map((layer) => ({ name: `${result.control?.label}: ${layer.category.label}`, table: layer.table })),
        { name: result.layers ? "Everyone together" : "", table: result.table },
      ];
      const { test, etaSquared } = result.table;
      return [
        ...(test ? [["Test", `${meansTestName(test)}: are the group averages the same in the population?`] as Item] : []),
        ...tables.map(({ name, table }): Item => [name ? `Result, ${name}` : "Result", table.test ? meansTestText(table.test) : "Could not be computed"]),
        ...(etaSquared !== null ? [["Variance explained (eta²)", `${fixed(etaSquared, 3)}: group explains ${pct(etaSquared * 100)} of the differences in the outcome`] as Item] : []),
      ];
    }
    case "correlation":
      return [
        ["Test", "t test: is the correlation different from zero in the population?"],
        ["Result", `t(${df(result.test.df)}) = ${num(result.test.statistic)}, ${pStatement(result.test.p)}`],
        ["Fitted line", `${result.y.label} = ${coef(result.line.intercept)} + (${coef(result.line.slope)} × ${result.x.label})`],
        ...(result.points.mode === "sample" ? [["Points drawn", `A random sample of ${count(result.points.x.length)} of ${count(result.points.sampledFrom)} cases; every case counts in the statistics`] as Item] : []),
      ];
    case "regression": {
      const { fit, model, dfModel, dfResidual, seType, iterations } = result;
      return [
        ["Method", model === "ols" ? "Ordinary least squares (OLS) linear regression" : "Logistic regression (maximum likelihood)"],
        ["Standard errors", seType === "classical" ? "Classical" : "Design-based (they account for the survey weights)"],
        ["Degrees of freedom", `${count(dfModel)} for the model, ${df(dfResidual)} residual`],
        ...(fit.fStatistic !== undefined ? [["Overall test", `F(${df(fit.fDf1 ?? dfModel)}, ${df(fit.fDf2 ?? dfResidual)}) = ${num(fit.fStatistic)}, ${pStatement(fit.fP ?? NaN)}`] as Item] : []),
        ...(fit.sigma !== undefined ? [["Residual standard error", `${num(fit.sigma)}: the typical size of a prediction error`] as Item] : []),
        ...(fit.deviance !== undefined ? [["Deviance", `${num(fit.deviance)} (${num(fit.nullDeviance ?? NaN)} without predictors)`] as Item] : []),
        ...(iterations !== undefined ? [["Iterations", String(iterations)] as Item] : []),
      ];
    }
  }
}
