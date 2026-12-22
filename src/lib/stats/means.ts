import type { Dataset } from "@/lib/data/dataset";
import { requireDifferent } from "./crosstab";
import { fUpperP, tCritical95, tTwoSidedP } from "./distributions";
import { AnalysisError } from "./errors";
import { computeMoments, meanInterval, type Moments } from "./moments";
import { pick, selectCases, smallSampleWarning, splitByIndex, type Cases } from "./sample";
import type { MeanDifference, MeansResult, MeansSpec, MeansTable, MeansTest } from "./types";
import {
  codeCategories,
  distinctValues,
  emptyCategoryWarning,
  requireNumeric,
  requireVariable,
  smallGroupWarning,
  varRef,
  type Coded,
} from "./variables";

export function runMeans(dataset: Dataset, spec: MeansSpec): MeansResult {
  const outcome = requireVariable(dataset, spec.outcome);
  const group = requireVariable(dataset, spec.group);
  const control = spec.control ? requireVariable(dataset, spec.control) : undefined;
  requireDifferent([spec.outcome, spec.group, spec.control]);

  const cases = selectCases(dataset, spec, [spec.outcome, spec.group, ...(spec.control ? [spec.control] : [])]);
  const y = pick(dataset.column(spec.outcome), cases.rows);
  const numericWarnings = requireNumeric(outcome, y, "Use a crosstab to compare its percentages across groups.");
  if (cases.n > 1 && distinctValues(y, 1)) {
    throw new AnalysisError(
      "CONSTANT",
      `Every case in this analysis has the same value on "${outcome.label}", so there are no differences to compare. Check your filters or choose another outcome.`,
    );
  }
  const groupCoded = codeCategories(group, pick(dataset.column(spec.group), cases.rows));

  const result: MeansResult = {
    kind: "means",
    spec,
    outcome: varRef(outcome),
    group: varRef(group),
    table: buildMeans(y, groupCoded, cases, null),
    sample: cases.info,
    warnings: [
      ...numericWarnings,
      ...smallSampleWarning(cases.n),
      ...emptyCategoryWarning(group, groupCoded.empty),
    ],
  };

  const named: { name: string; table: MeansTable }[] = [];
  if (control) {
    const controlCoded = codeCategories(control, pick(dataset.column(spec.control!), cases.rows));
    const layers = splitByIndex(controlCoded.index, controlCoded.categories.length);
    result.control = varRef(control);
    result.layers = controlCoded.categories.map((category, i) => ({
      category,
      table: buildMeans(y, groupCoded, cases, layers[i]),
    }));
    result.warnings.push(...emptyCategoryWarning(control, controlCoded.empty));
    for (const layer of result.layers) named.push({ name: layer.category.label, table: layer.table });
  } else {
    named.push({ name: "", table: result.table });
  }
  if (cases.n >= 30) {
    const small = named.flatMap(({ name, table }) =>
      table.groups.filter((g) => g.n < 30).map((g) => (name ? `${name}: ${g.category.label}` : g.category.label)),
    );
    result.warnings.push(...smallGroupWarning(small));
  }
  if (groupCoded.categories.length > 15) {
    result.warnings.push({
      code: "MANY_CATEGORIES",
      message: `"${group.label}" has ${groupCoded.categories.length} groups, which is a lot to compare at once.`,
    });
  }
  return result;
}

function buildMeans(y: Float64Array, groups: Coded, cases: Cases, selection: Int32Array | null): MeansTable {
  const weighted = cases.weights !== null;
  const values = selection ? pick(y, selection) : y;
  const weights = selection && cases.weights ? pick(cases.weights, selection) : cases.weights;
  const index = selection ? Int32Array.from(selection, (i) => groups.index[i]) : groups.index;
  const members = splitByIndex(index, groups.categories.length);

  const present = groups.categories
    .map((category, g) => ({ category, rows: members[g] }))
    .filter(({ rows }) => rows.length > 0)
    .map(({ category, rows }) => ({
      category,
      moments: computeMoments(pick(values, rows), weights ? pick(weights, rows) : null, cases.varianceScale),
    }));
  const overall = computeMoments(values, weights, cases.varianceScale);

  const table: MeansTable = {
    groups: present.map(({ category, moments }) => ({
      category,
      n: moments.n,
      mean: moments.mean,
      sd: moments.sd,
      se: moments.se,
      ...meanInterval(moments, weighted),
    })),
    overall: {
      n: overall.n,
      mean: overall.mean,
      sd: overall.sd,
      se: overall.se,
      ...meanInterval(overall, weighted),
    },
    test: null,
    etaSquared: null,
  };
  if (present.length < 2) return table;

  const stats = present.map(({ moments }) => moments);
  let between = 0;
  let within = 0;
  for (const group of stats) {
    between += group.sumW * (group.mean - overall.mean) ** 2;
    within += group.squares;
  }
  if (overall.squares > 0) table.etaSquared = Math.min(1, between / (between + within));
  // No spread inside any group (up to rounding): standard errors are zero and no test is meaningful.
  const noSpread = within <= 1e-20 * (between + within + overall.sumW * overall.mean ** 2);

  if (stats.length === 2) {
    const [first, second] = stats;
    const estimate = second.mean - first.mean;
    const se = Math.sqrt(varianceOfMean(first) + varianceOfMean(second));
    const testable = !noSpread && se > 0 && (weighted ? overall.n > 2 : first.n > 1 && second.n > 1);
    let df = overall.n - 2;
    if (!weighted) {
      const a = first.se ** 2;
      const b = second.se ** 2;
      df = (a + b) ** 2 / ((a * a) / (first.n - 1) + (b * b) / (second.n - 1));
    }
    const half = testable ? tCritical95(df) * se : NaN;
    const difference: MeanDifference = {
      between: [present[0].category.code, present[1].category.code],
      estimate,
      se: testable ? se : NaN,
      ciLow: estimate - half,
      ciHigh: estimate + half,
    };
    table.difference = difference;
    if (testable) {
      const statistic = estimate / se;
      table.test = { method: weighted ? "svy-t" : "welch-t", statistic, df, p: tTwoSidedP(statistic, df) };
    }
    return table;
  }

  const df1 = stats.length - 1;
  const df2 = overall.n - stats.length;
  if (df2 > 0 && !noSpread) {
    const statistic = weighted ? waldF(stats) : between / df1 / (within / df2);
    if (Number.isFinite(statistic)) {
      const test: MeansTest = {
        method: weighted ? "svy-wald-f" : "anova-f",
        statistic,
        df: df1,
        df2,
        p: fUpperP(statistic, df1, df2),
      };
      table.test = test;
    }
  }
  return table;
}

/** A group with one case contributes no estimated variance (as in svyglm). */
const varianceOfMean = (group: Moments) => (group.n > 1 ? group.se ** 2 : 0);

/**
 * Wald F that all group means are equal, R: regTermTest(svyglm(y ~ factor(g)), ~factor(g)).
 * Group means from disjoint groups are uncorrelated under a weights-only design, so
 * beta' V⁻¹ beta reduces to a precision-weighted sum of squares. NaN when V is singular.
 */
function waldF(groups: Moments[]): number {
  const variances = groups.map(varianceOfMean);
  const exact = groups.filter((_, i) => !(variances[i] > 0));
  if (exact.length > 1) return NaN;
  let centre: number;
  if (exact.length === 1) {
    centre = exact[0].mean;
  } else {
    let precision = 0;
    let sum = 0;
    groups.forEach((group, i) => {
      precision += 1 / variances[i];
      sum += group.mean / variances[i];
    });
    centre = sum / precision;
  }
  let chi2 = 0;
  groups.forEach((group, i) => {
    if (variances[i] > 0) chi2 += (group.mean - centre) ** 2 / variances[i];
  });
  return chi2 / (groups.length - 1);
}
